/** Runs one race: marbles, rules and results. No graphics, no clock, no randomness beyond the seed. */
import type { RigidBody, World } from '@dimforge/rapier3d-deterministic-compat';
import { applyBoost, boostOf, catchLanding, catchUp, looksGood, newSlot, wasWasted, type Slot } from './boosts.ts';
import type { GameData } from './data.ts';
import { PI, type V3 } from './dmath.ts';
import { locate, newCursor, type Cursor } from './locate.ts';
import { applyLosses, marbleBody, spawnMarble, type MarbleBody, type Rapier } from './marble.ts';
import { addSpinner, kickFromPegs } from './obstacles.ts';
import { cm } from './pieces.ts';
import { Recording, STRIDE, type EventType, type RaceEvent } from './recorder.ts';
import { Rng } from './rng.ts';
import type { Track } from './track.ts';
import { buildWorld } from './world.ts';

export interface Racer {
  name: string;
  marble: string;
  /** Boost ids, one use each. */
  boosts?: string[];
}

export interface RaceSetup {
  /** Hidden from players until the race is over. */
  seed: number;
  racers: Racer[];
  record: boolean;
}

export type Status = 'racing' | 'finished' | 'out';

export interface Result {
  racer: number;
  place: number;
  status: Status;
  seconds: number | null;
}

interface Runner {
  body: RigidBody;
  build: MarbleBody;
  cursor: Cursor;
  status: Status;
  seconds: number | null;
  speed: number;
  checkpoint: number;
  nudges: number;
  resets: number;
  /** Where it was when it last moved a meaningful distance, and when. */
  restPos: V3;
  restTime: number;
  kickReadyAt: number;
  slots: Slot[];
}

export interface BoostView {
  id: string;
  used: boolean;
  active: boolean;
  ready: boolean;
}

/** How finely the leader's progress is timed, for gaps. */
const GAP_STEP = cm(1);

/** Cornering loss for this marble here, less whatever a running Grip boost cancels. */
function cornerLoss(r: Runner, data: GameData): number {
  const grip = r.slots.find((s) => s.id === 'grip' && s.left > 0);
  return r.build.cornerLoss * (grip ? 1 - boostOf(data, 'grip').cornerLossCut! : 1);
}

export const RESET_STUCK = 1;
export const RESET_ESCAPED = 2;

export class Race {
  readonly track: Track;
  readonly setup: RaceSetup;
  events: RaceEvent[] = [];
  recording: Recording | null;
  /** Lane for each racer, drawn from the seed. */
  readonly gateOrder: number[];
  escapes = 0;
  leadChanges = 0;
  done = false;

  private readonly data: GameData;
  private readonly R: Rapier;
  private world: World;
  private runners: Runner[];
  private arms: RigidBody[];
  private nudgeRng: Rng;
  private readonly dt: number;
  private readonly frame: Float32Array;
  private readonly poweredPegs;
  private steps = 0;
  private leader = -1;
  private challenger = -1;
  private challengeStart = 0;
  /** When the first marble reached each step along the track. */
  private firstAt: number[] = [0];

  constructor(R: Rapier, data: GameData, track: Track, setup: RaceSetup) {
    this.R = R;
    this.data = data;
    this.track = track;
    this.setup = setup;
    this.dt = 1 / data.physics.stepsPerSecond;
    this.world = buildWorld(R, data, track);
    this.nudgeRng = new Rng(setup.seed, 3);
    const lanes = track.gates.map((_, i) => i);
    this.gateOrder = new Rng(setup.seed, 1).shuffled(lanes).slice(0, setup.racers.length);
    const spinRng = new Rng(setup.seed, 2);
    this.arms = track.spinners.map((s) => addSpinner(R, this.world, data, s, spinRng.range(0, 2 * PI)));
    this.poweredPegs = track.pegs.filter((p) => p.powered);
    this.runners = setup.racers.map((racer, i) => {
      const def = data.marbles.find((m) => m.id === racer.marble);
      if (!def) throw new Error(`No marble called ${racer.marble}`);
      const build = marbleBody(def.stats, data);
      const at = track.gates[this.gateOrder[i]!]!;
      return {
        body: spawnMarble(R, this.world, build, at), build, cursor: newCursor(), status: 'racing' as Status, seconds: null,
        speed: 0, checkpoint: 0, nudges: 0, resets: 0, restPos: at, restTime: 0, kickReadyAt: 0,
        slots: (racer.boosts ?? []).map((id) => newSlot(boostOf(data, id).id)),
      };
    });
    for (const r of this.runners) this.find(r);
    const bodies = this.runners.length + this.arms.length;
    this.frame = new Float32Array(bodies * STRIDE);
    this.recording = setup.record ? new Recording(bodies, data.physics.stepsPerSecond) : null;
    this.record();
    this.log('drop', -1);
  }

  get time(): number {
    return this.steps * this.dt;
  }

  step(): void {
    if (this.done) return;
    const { surfaces, obstacles } = this.data;
    for (const r of this.runners) {
      if (r.status === 'out') continue;
      r.speed = applyLosses(r.body, r.build, this.data, r.cursor.onSurface, surfaces[r.cursor.surface]!.rolling, Math.abs(r.cursor.bend), cornerLoss(r, this.data));
      if (this.poweredPegs.length > 0 && this.time >= r.kickReadyAt && kickFromPegs(r.body, r.build, this.poweredPegs, r.cursor.dir, this.data)) {
        r.kickReadyAt = this.time + obstacles.pegs.poweredCooldownSeconds;
      }
    }
    const falls = this.runBoosts();
    for (let k = 0; k < this.data.physics.halfSteps; k++) this.world.step();
    this.steps++;
    for (const check of falls) check();
    this.runners.forEach((r, i) => this.follow(r, i));
    this.watchLead();
    this.timeLeader();
    this.record();
    if (this.time >= this.data.rules.maxRaceSeconds) this.runners.forEach((r, i) => r.status === 'racing' && this.retire(r, i));
    if (this.runners.every((r) => r.status !== 'racing')) this.finishRace();
  }

  runToEnd(): void {
    while (!this.done) this.step();
  }

  /** Racer indexes from first to last right now. */
  standings(): number[] {
    return this.runners.map((_, i) => i).sort((a, b) => this.compare(a, b));
  }

  results(): Result[] {
    return this.standings().map((racer, i) => {
      const r = this.runners[racer]!;
      return { racer, place: i + 1, status: r.status, seconds: r.seconds };
    });
  }

  /** A racer's boosts as they stand. Bots and buttons read this. */
  slots(racer: number): readonly Slot[] {
    return this.runners[racer]!.slots;
  }

  boosts(racer: number): BoostView[] {
    return this.slots(racer).map((s, k) => ({ id: s.id, used: s.used, active: s.left > 0, ready: this.glows(racer, k) }));
  }

  /** True when conditions are good for this boost. */
  glows(racer: number, slot: number): boolean {
    const r = this.runners[racer]!;
    const s = r.slots[slot];
    if (!s || s.used || r.status !== 'racing') return false;
    return looksGood(boostOf(this.data, s.id), { track: this.track, cursor: r.cursor, speed: r.speed, clearAhead: this.clearAhead(r) });
  }

  /** Uses a boost. Returns false if it was already used or there is nothing in that slot. */
  press(racer: number, slot: number): boolean {
    const r = this.runners[racer]!;
    const s = r.slots[slot];
    if (!s || s.used || r.status !== 'racing' || this.done) return false;
    s.used = true;
    s.left = boostOf(this.data, s.id).seconds!;
    s.strength = catchUp(this.gapSeconds(racer), this.data.boosts.catchUp);
    this.log('boost_used', racer, slot);
    return true;
  }

  /** How long ago the first marble was where this one is now. */
  gapSeconds(racer: number): number {
    const k = Math.floor(this.runners[racer]!.cursor.s / GAP_STEP);
    return Math.max(0, this.time - (this.firstAt[Math.max(0, k)] ?? this.time));
  }

  /** A second copy of this race that carries on exactly as this one would. It keeps no recording. */
  fork(): Race {
    const copy = Object.assign(Object.create(Race.prototype) as Race, this);
    const world = this.R.World.restoreSnapshot(this.world.takeSnapshot());
    copy.world = world;
    copy.recording = null;
    copy.events = [...this.events];
    copy.firstAt = [...this.firstAt];
    copy.nudgeRng = this.nudgeRng.copy();
    copy.arms = this.arms.map((a) => world.getRigidBody(a.handle));
    copy.runners = this.runners.map((r) => ({
      ...r, body: world.getRigidBody(r.body.handle), cursor: { ...r.cursor }, slots: r.slots.map((s) => ({ ...s })),
    }));
    return copy;
  }

  statusOf(racer: number): Status {
    return this.runners[racer]!.status;
  }

  secondsOf(racer: number): number | null {
    return this.runners[racer]!.seconds;
  }

  progressOf(racer: number): number {
    return this.runners[racer]!.cursor.s;
  }

  /** True while a marble is circling in a funnel. */
  inBowl(racer: number): boolean {
    return this.track.sections[this.runners[racer]!.cursor.section]!.kind === 'funnel';
  }

  /** Which way the track runs where this marble is. */
  headingOf(racer: number): V3 {
    return this.runners[racer]!.cursor.dir;
  }

  speedOf(racer: number): number {
    return this.runners[racer]!.speed;
  }

  positions(): V3[] {
    return this.runners.map((r) => {
      const p = r.body.translation();
      return [p.x, p.y, p.z];
    });
  }

  /** Frees the physics memory. */
  dispose(): void {
    this.world.free();
  }

  private compare(a: number, b: number): number {
    const ra = this.runners[a]!;
    const rb = this.runners[b]!;
    if (ra.seconds !== null || rb.seconds !== null) return (ra.seconds ?? Infinity) - (rb.seconds ?? Infinity);
    if (ra.status !== rb.status) return ra.status === 'out' ? 1 : -1;
    return rb.cursor.s - ra.cursor.s || a - b;
  }

  private clearAhead(r: Runner): number {
    let gap = Infinity;
    for (const o of this.runners) {
      if (o === r || o.status !== 'racing') continue;
      const d = o.cursor.s - r.cursor.s;
      if (d > 0 && d < gap && Math.abs(o.cursor.lateral - r.cursor.lateral) < r.build.radius * 1.5) gap = d;
    }
    return gap;
  }

  /** Applies running boosts. Returns the checks to make once the physics has moved. */
  private runBoosts(): (() => void)[] {
    const after: (() => void)[] = [];
    this.runners.forEach((r, i) => {
      for (let k = 0; k < r.slots.length; k++) {
        const s = r.slots[k]!;
        if (s.left <= 0) continue;
        const def = boostOf(this.data, s.id);
        const end = (): void => {
          s.left = 0;
          if (wasWasted(s, def)) this.log('boost_wasted', i, k);
        };
        if (r.status !== 'racing') {
          end();
          continue;
        }
        applyBoost(s, def, r.body, this.track, r.cursor, this.dt);
        const v = r.body.linvel();
        const before: V3 = [v.x, v.y, v.z];
        s.left -= this.dt;
        after.push(() => {
          const caught = s.id === 'bounce_save'
            && catchLanding(s, def, r.body, r.build, before, r.cursor, this.data.physics.gravity * this.dt);
          if (caught || s.left <= 0) end();
        });
      }
    });
    return after;
  }

  private timeLeader(): void {
    let far = 0;
    for (const r of this.runners) if (r.status !== 'out') far = Math.max(far, r.cursor.s);
    const k = Math.floor(far / GAP_STEP);
    while (this.firstAt.length <= k) this.firstAt.push(this.time);
  }

  private find(r: Runner): void {
    const p = r.body.translation();
    locate(this.track, r.cursor, p.x, p.y, p.z, r.build.radius);
  }

  /** Updates one marble's place on the track and applies the finish, stuck and reset rules. */
  private follow(r: Runner, i: number): void {
    if (r.status !== 'racing') return;
    const before = r.cursor.s;
    this.find(r);
    const { s } = r.cursor;
    const { finishS, checkpoints } = this.track;
    if (r.cursor.outside) {
      this.escapes++;
      this.sendBack(r, i, RESET_ESCAPED);
      return;
    }
    if (s >= finishS) {
      // The line was crossed part-way through this step.
      const u = s > before ? (finishS - before) / (s - before) : 1;
      r.seconds = this.time - this.dt + this.dt * Math.min(Math.max(u, 0), 1);
      r.status = 'finished';
      r.body.setLinearDamping(2);
      this.log('finish', i, r.seconds);
      return;
    }
    while (r.checkpoint + 1 < checkpoints.length && s >= checkpoints[r.checkpoint + 1]!.s) {
      r.checkpoint++;
      r.nudges = 0;
      this.log('checkpoint', i, r.checkpoint);
    }
    this.watchStuck(r, i);
  }

  private watchStuck(r: Runner, i: number): void {
    const { rules } = this.data;
    const p = r.body.translation();
    const dx = p.x - r.restPos[0], dy = p.y - r.restPos[1], dz = p.z - r.restPos[2];
    const limit = cm(rules.stuckDistanceCm);
    if (dx * dx + dy * dy + dz * dz > limit * limit) {
      r.restPos = [p.x, p.y, p.z];
      r.restTime = this.time;
      return;
    }
    if (this.time - r.restTime < rules.stuckSeconds) return;
    r.restTime = this.time;
    if (r.nudges >= rules.nudgesBeforeReset) {
      this.sendBack(r, i, RESET_STUCK);
      return;
    }
    r.nudges++;
    this.log('stuck', i, r.nudges);
    const d = r.cursor.dir;
    const k = rules.nudgeSpeed * r.build.mass;
    const wobble = () => this.nudgeRng.range(-0.5, 0.5);
    r.body.applyImpulse({ x: (d[0] + wobble()) * k, y: (d[1] + 0.3) * k, z: (d[2] + wobble()) * k }, true);
  }

  private sendBack(r: Runner, i: number, reason: number): void {
    r.resets++;
    r.nudges = 0;
    if (r.resets >= this.data.rules.resetsBeforeOut) {
      this.retire(r, i);
      return;
    }
    const at = this.freeSpot(r);
    r.body.setTranslation({ x: at[0], y: at[1], z: at[2] }, true);
    r.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    r.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    r.restPos = at;
    r.restTime = this.time;
    this.log('reset', i, reason);
    this.find(r);
  }

  /** The nearest clear space at a marble's checkpoint, stacking upward if the lane is full. */
  private freeSpot(r: Runner): V3 {
    const cp = this.track.checkpoints[r.checkpoint]!;
    r.cursor.section = cp.section;
    r.cursor.ring = 0;
    const { c, right, up } = cp.ring;
    const gap = r.build.radius * 2.1;
    for (let layer = 0; ; layer++) {
      for (const lane of [0, 1, -1]) {
        const h = r.build.radius * 1.05 + layer * gap;
        const spot: V3 = [
          c[0] + right[0] * lane * gap + up[0] * h,
          c[1] + right[1] * lane * gap + up[1] * h,
          c[2] + right[2] * lane * gap + up[2] * h,
        ];
        const clear = this.runners.every((o) => {
          if (o === r || o.status === 'out') return true;
          const p = o.body.translation();
          const dx = p.x - spot[0], dy = p.y - spot[1], dz = p.z - spot[2];
          return dx * dx + dy * dy + dz * dz > gap * gap;
        });
        if (clear || layer > 3) return spot;
      }
    }
  }

  private retire(r: Runner, i: number): void {
    r.status = 'out';
    r.body.setEnabled(false);
    this.log('out', i);
  }

  /** A new leader only counts once they've held it for a moment, or won with it. */
  private watchLead(): void {
    let best = 0;
    for (let i = 1; i < this.runners.length; i++) if (this.compare(i, best) < 0) best = i;
    if (this.leader === -1) {
      this.leader = best;
      return;
    }
    if (best === this.leader) {
      this.challenger = -1;
      return;
    }
    if (best !== this.challenger) {
      this.challenger = best;
      this.challengeStart = this.time;
    }
    const won = this.runners[best]!.seconds !== null;
    if (won || this.time - this.challengeStart >= this.data.rules.leadChangeHoldSeconds) {
      this.leader = best;
      this.challenger = -1;
      this.leadChanges++;
      this.log('lead_change', best);
    }
  }

  private finishRace(): void {
    this.done = true;
    const [first, second] = this.results();
    if (first?.seconds != null && second?.seconds != null && second.seconds - first.seconds < this.data.rules.deadHeatSeconds) {
      this.log('dead_heat', first.racer, second.racer);
    }
  }

  private log(type: EventType, racer: number, value = 0): void {
    this.events.push({ t: this.time, type, racer, value });
  }

  private record(): void {
    if (!this.recording) return;
    const bodies = [...this.runners.map((r) => r.body), ...this.arms];
    bodies.forEach((b, i) => {
      const p = b.translation();
      const q = b.rotation();
      this.frame.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * STRIDE);
    });
    this.recording.push(this.frame);
  }
}
