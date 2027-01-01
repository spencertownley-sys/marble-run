/** Lists the shots on offer right now: what each camera would show, and how well it suits this bit of track. */
import * as THREE from 'three';
import type { ViewState } from '../app/contract.ts';
import { featureAt, type Feature, type Track } from '../sim/track.ts';
import { RULES, type Director, type Option, type Shot } from './director.ts';
import { facingOf, headingOf } from './operator.ts';
import { v3, type Pose, type Rigs } from './rigs.ts';
import type { Sight } from './sight.ts';

/** Part of the picture something else covers, from -1 to 1 across and up. */
export interface Covered {
  left: number;
  right: number;
  bottom: number;
  top: number;
}
const EDGE = 0.92;
/** A fixed camera must still have its marble this many seconds from now. */
const STAY = RULES.minHold + 0.2;
/** Marbles speed up after a slow moment, so never plan for less than this. */
const CRUISE = 5;
const MAX_SUBJECTS = 4;

export class Scout {
  /** What the small windows and the HUD hide in the main view. */
  covered: Covered[] = [];
  private readonly rigs: Rigs;
  private readonly sight: Sight;
  private readonly track: Track;
  private readonly lens = new THREE.PerspectiveCamera(40, 1, 0.04, 140);

  constructor(rigs: Rigs, sight: Sight, track: Track) {
    this.rigs = rigs;
    this.sight = sight;
    this.track = track;
  }

  /** True if a marble is in this camera's picture with nothing in front of it. */
  sees(camera: THREE.PerspectiveCamera, i: number): boolean {
    const p = this.rigs.place(i);
    const q = p.clone().project(camera);
    if (q.z > 1 || Math.abs(q.x) > EDGE || Math.abs(q.y) > EDGE) return false;
    if (this.covered.some((c) => q.x > c.left && q.x < c.right && q.y > c.bottom && q.y < c.top)) return false;
    const from = v3(camera.position);
    return this.sight.clear(from, v3(p)) || this.sight.clear(from, this.rigs.top(p));
  }

  options(state: ViewState, director: Director): Option[] {
    const finish = this.finish(state, director.shot);
    return this.subjects(state, director).flatMap((i) => {
      const feature = featureAt(this.track, state.racers[i]!.progress);
      const out: Option[] = [];
      for (const lens of ['overhead', 'chase', 'eye'] as const) out.push(this.option({ lens, subject: i, spot: -1 }, state, feature));
      for (const spot of this.spotsFor(state, i, director.shot)) out.push(this.option({ lens: 'trackside', subject: i, spot }, state, feature));
      return out;
    }).concat(finish);
  }

  /** Racers close to the line. A player comes first, then whoever is nearest to it. */
  arriving(state: ViewState): number | undefined {
    const near = state.order.filter((i) => state.racers[i]!.racing && this.track.finishS - state.racers[i]!.progress < RULES.finishZone);
    return near.find((i) => state.players.includes(i)) ?? near[0];
  }

  /** The finish camera, once somebody is coming. It stays on offer while it is on air, since more may be on the way. */
  private finish(state: ViewState, onAir: Shot | null): Option[] {
    const held = onAir?.lens === 'finish';
    const i = this.arriving(state) ?? (held ? onAir.subject : undefined);
    if (i === undefined) return [];
    const o = this.option({ lens: 'finish', subject: i, spot: -1 }, state, undefined);
    return [{ ...o, sees: o.sees || held }];
  }

  /** Players first, then the leader, then whoever else is worth watching. */
  private subjects(state: ViewState, director: Director): number[] {
    const all = new Set(state.players);
    const held = director.shot?.subject;
    if (held !== undefined) all.add(held);
    const racing = state.order.filter((i) => state.racers[i]!.racing);
    if (racing.length > 0) all.add(racing[0]!);
    const rest = [...racing].sort((a, b) => director.interest(state, b) - director.interest(state, a));
    for (const i of rest) if (all.size < MAX_SUBJECTS) all.add(i);
    return [...all];
  }

  /** Fixed cameras that will have this marble for long enough, best first, plus the one on air. */
  private spotsFor(state: ViewState, i: number, onAir: Shot | null): number[] {
    const { progress, speed } = state.racers[i]!;
    const room = (k: number): number => this.rigs.spots[k]!.s1 - progress - Math.max(speed, CRUISE) * STAY;
    const good = this.rigs.spots.map((_, k) => k).filter((k) => this.rigs.spots[k]!.s0 <= progress && room(k) > 0);
    const near = (k: number): number => this.rigs.place(i).distanceTo(new THREE.Vector3(...this.rigs.spots[k]!.pos));
    good.sort((a, b) => near(a) - Math.min(room(a), 8) * 0.3 - (near(b) - Math.min(room(b), 8) * 0.3));
    const out = good.slice(0, 2);
    if (onAir?.lens === 'trackside' && onAir.subject === i && !out.includes(onAir.spot)) out.push(onAir.spot);
    return out;
  }

  private option(shot: Shot, state: ViewState, feature: Feature | undefined): Option {
    const i = shot.subject;
    const pose = this.rigs.pose(shot, state, headingOf(state, i));
    this.aim(pose);
    const fits = this.suits(shot, state, feature);
    return {
      ...shot,
      // The marble itself isn't in its own eye view, so all that matters is that the view makes sense.
      sees: fits > -Infinity && (shot.lens === 'eye' ? state.racers[i]!.racing : this.sees(this.lens, i)),
      shows: state.players.filter((p) => !(shot.lens === 'eye' && p === i) && this.sees(this.lens, p)),
      facing: facingOf(pose, state, i),
      fit: Math.max(fits, -9),
    };
  }

  private aim(pose: Pose): void {
    this.lens.position.copy(pose.at);
    this.lens.lookAt(pose.look);
    this.lens.fov = pose.fov;
    this.lens.aspect = this.rigs.aspect;
    this.lens.updateProjectionMatrix();
    this.lens.updateMatrixWorld();
  }

  /** Taste: which camera suits which piece. -Infinity means never. */
  private suits(shot: Shot, state: ViewState, feature: Feature | undefined): number {
    const r = state.racers[shot.subject]!;
    const curve = feature?.kind === 'curve';
    switch (shot.lens) {
      case 'overhead': return r.inBowl ? 3.5 : feature?.kind === 'pegs' ? 1.8 : 1;
      case 'trackside': {
        // Leave a fixed camera just before its marble goes out of sight, not after.
        const ending = this.rigs.spots[shot.spot]!.s1 - r.progress < r.speed * 0.6;
        return 1.7 + (curve ? 0.8 : 0) - (ending ? 5 : 0);
      }
      case 'chase': {
        if (r.inBowl || !r.racing) return -Infinity;
        const ahead = this.track.features.find((f) => f.s0 > r.progress);
        if (curve) return feature!.turn > 360 ? -3 : -1;
        // Don't start behind a marble that is about to go round a bend or into a funnel.
        if (ahead && ahead.kind !== 'pegs' && ahead.kind !== 'spinner' && ahead.s0 - r.progress < r.speed * 2) return 0.2;
        return feature ? 2 : 1.6;
      }
      case 'eye': return r.inBowl || !r.racing ? -Infinity : curve ? -1 : 0.9;
      case 'finish': return r.racing ? 2.5 : 0.5;
    }
  }
}
