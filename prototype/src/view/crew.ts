/** The whole camera crew for one race: the main view, and who shoots the small windows. Nothing here draws. */
import type * as THREE from 'three';
import type { ViewState } from '../app/contract.ts';
import type { Track } from '../sim/track.ts';
import { Director, RULES, same, type Lens, type OnAir, type Option, type Shot } from './director.ts';
import { Operator } from './operator.ts';
import { Rigs, type Actors } from './rigs.ts';
import { sceneryOf } from './scenery.ts';
import { Scout } from './scout.ts';
import { Sight } from './sight.ts';
import { placeTrackside } from './trackside.ts';

const COUNTDOWN = 3;
const SMALL_WINDOWS = 2;
const WIDE = 16 / 9;
/** Small pictures are framed a little tighter, so the marbles in them aren't specks. */
const SMALL_ZOOM: Record<Lens, number> = { overhead: 1.6, trackside: 1.5, chase: 1.25, eye: 1, finish: 1.3 };
/** Two shots of marbles this near each other, by the same kind of camera, are the same picture twice. */
const ALIKE = 3.5;
const eyeOf = (shot: Shot): number | null => (shot.lens === 'eye' ? shot.subject : null);
const LENS_NAMES: Record<Lens, string> = {
  overhead: 'From above', trackside: 'Trackside', chase: 'Chase', eye: "Marble's eye", finish: 'Finish line',
};

/** A small window's camera, and how long it has held its shot. */
interface Unit {
  operator: Operator;
  shot: Shot | null;
  held: number;
  /** The player put this shot here, so leave it for a while. */
  keepFor: number;
}

export class Crew {
  main = new Operator();
  mainName = 'Line-up';
  readonly director: Director;
  readonly scout: Scout;
  readonly rigs: Rigs;
  /** Width over height of the main view. */
  aspect = WIDE;
  /** How many small windows to run. */
  wanted = SMALL_WINDOWS;
  private units: Unit[] = [];
  private closeness = 0;
  private sinceLook = 0;
  private phase: ViewState['phase'] = 'setup';
  private offers: Option[] = [];
  private last: ViewState | null = null;

  constructor(actors: Actors, track: Track, seed: number) {
    const sight = new Sight(track, sceneryOf(track)?.solids);
    this.rigs = new Rigs(actors, track, sight, placeTrackside(track, sight));
    this.scout = new Scout(this.rigs, sight, track);
    this.director = new Director(track, seed);
  }

  reset(seed: number): void {
    this.director.reset(seed);
    this.units = [];
    this.closeness = this.sinceLook = 0;
    this.phase = 'setup';
  }

  /** The small windows with a shot, in the order they are drawn. */
  get windows(): { index: number; camera: THREE.PerspectiveCamera; eye: number | null; name: string }[] {
    return this.units.flatMap((u, index) => (u.shot
      ? [{ index, camera: u.operator.camera, eye: eyeOf(u.shot), name: this.nameOf(u.shot, this.last) }] : []));
  }

  /** Every shot on screen, the main one first. */
  get shots(): Shot[] {
    return [this.director.shot, ...this.units.map((u) => u.shot)].filter((s) => s !== null);
  }

  /** The marble the main view looks out from, if it is an eye view. */
  get mainEye(): number | null {
    return this.main.shot && eyeOf(this.main.shot);
  }

  /** The player asked for the next camera. Only the race has any to choose from, and a press is never saved for later. */
  next(): void {
    if (this.phase === 'racing' || this.phase === 'over') this.director.next();
  }

  /** Puts a window's shot on the main view and the main shot in the window. */
  swap(index: number): void {
    const unit = this.units[index];
    const old = this.director.shot;
    if (!unit?.shot || !old) return;
    [this.main, unit.operator] = [unit.operator, this.main];
    this.director.take(unit.shot);
    unit.shot = old;
    unit.held = 0;
    unit.keepFor = RULES.playerHold;
  }

  update(state: ViewState): void {
    this.last = state;
    this.rigs.aspect = this.aspect;
    const cut = state.phase !== this.phase;
    this.phase = state.phase;
    if (state.phase === 'setup' || state.phase === 'countdown') {
      this.closeness = state.phase === 'setup' ? 0 : Math.min(1, this.closeness + state.dt / COUNTDOWN);
      this.main.hold(this.rigs.lineUp(this.closeness), Infinity);
      this.mainName = 'Line-up';
      this.units = [];
    } else if (state.phase === 'photo' && state.photo) {
      this.director.note(state);
      this.main.hold(this.rigs.photo(state.photo), cut ? Infinity : state.dt);
      this.mainName = LENS_NAMES.finish;
      this.units = [];
    } else {
      this.race(state);
    }
    this.main.frame(this.aspect);
  }

  private race(state: ViewState): void {
    if (state.phase === 'over') this.units = [];
    const shot = this.director.update(state, this.onAir(state), () => this.look(state));
    if (!shot) return;
    this.main.follow(shot, this.rigs, state);
    this.mainName = this.nameOf(shot, state);
    if (state.phase === 'racing') this.shootWindows(state, shot);
  }

  private look(state: ViewState): Option[] {
    this.offers = this.scout.options(state, this.director);
    this.sinceLook = 0;
    return this.offers;
  }

  private onAir(state: ViewState): OnAir | null {
    const { shot } = this.director;
    if (!shot) return null;
    const r = state.racers[shot.subject]!;
    if (shot.lens === 'finish') return { sees: true, facing: this.main.facing(state) };
    const sees = shot.lens === 'eye' || shot.lens === 'chase' ? !r.inBowl && r.racing : this.scout.sees(this.main.camera, shot.subject);
    return { sees, facing: this.main.facing(state) };
  }

  /** Each window shows something the main view doesn't: you, and whoever you are racing. */
  private shootWindows(state: ViewState, main: Shot): void {
    while (this.units.length < this.wanted) this.units.push({ operator: new Operator(), shot: null, held: 0, keepFor: 0 });
    this.units.length = this.wanted;
    this.sinceLook += state.dt;
    const taken: Shot[] = [main];
    const due = this.units.some((u, k) => !u.shot || this.stale(u, state) || this.owed(state, k) !== undefined || taken.some((t) => this.alike(state, t, u.shot!)));
    if (due && this.sinceLook > 0.1) this.look(state);
    this.rigs.aspect = WIDE;
    this.units.forEach((u, k) => {
      u.held += state.dt;
      u.keepFor -= state.dt;
      const clash = u.shot !== null && taken.some((t) => (u.held > RULES.minHold ? this.alike(state, t, u.shot!) : this.twins(state, t, u.shot!)));
      const back = this.owed(state, k);
      if (!u.shot || clash || this.stale(u, state) || back !== undefined || (u.held > RULES.minHold && u.keepFor <= 0)) {
        // Filling in for a player who was out of sight: only that player's return can cut it short.
        const filling = back !== undefined && !clash && !this.stale(u, state) && u.held <= RULES.minHold;
        const wants = this.wants(state, k).filter((w) => !filling || w.subject === back);
        // One window is better than the same picture twice, except when each player needs their own.
        const pick = this.pick(wants, (o) => taken.some((t) => this.alike(state, t, o))) ?? (state.players.length > 1 ? this.pick(wants, (o) => taken.some((t) => same(t, o))) : undefined);
        if (pick && !(u.shot && same(pick, u.shot))) {
          u.shot = { lens: pick.lens, subject: pick.subject, spot: pick.spot };
          u.held = 0;
        } else if (clash || this.stale(u, state)) {
          u.shot = null;
        }
      }
      if (!u.shot) return;
      u.operator.follow(u.shot, this.rigs, state);
      u.operator.frame(WIDE, SMALL_ZOOM[u.shot.lens]);
      taken.push(u.shot);
    });
  }

  /** With two players, the one this window should be showing but isn't. Nobody is owed a shot the player put there. */
  private owed(state: ViewState, k: number): number | undefined {
    const u = this.units[k]!;
    const mine = state.players.filter((p) => state.racers[p]!.racing);
    if (mine.length < 2 || !u.shot || u.keepFor > 0) return undefined;
    const own = mine[k % mine.length]!;
    return u.shot.subject === own ? undefined : own;
  }

  /** The very same picture. From above, a bowl fills the view whichever marble in it you follow. */
  private twins(state: ViewState, a: Shot, b: Shot): boolean {
    const above = a.lens === 'overhead' && b.lens === 'overhead';
    return same(a, b) || (above && state.racers[a.subject]!.inBowl && state.racers[b.subject]!.inBowl);
  }

  /** Too close to bother showing both. */
  private alike(state: ViewState, a: Shot, b: Shot): boolean {
    if (this.twins(state, a, b)) return true;
    const fixed = a.lens === 'overhead' || (a.lens === 'trackside' && a.spot === b.spot);
    return a.lens === b.lens && fixed && Math.abs(state.racers[a.subject]!.progress - state.racers[b.subject]!.progress) < ALIKE;
  }

  /** The window's shot no longer shows its marble. */
  private stale(u: Unit, state: ViewState): boolean {
    if (!u.shot) return true;
    const r = state.racers[u.shot.subject]!;
    if (u.shot.lens === 'finish') return u.held > RULES.minHold * 2 && !r.racing;
    if (u.shot.lens === 'eye' || u.shot.lens === 'chase') return r.inBowl || !r.racing;
    return !r.racing || (u.shot.lens === 'trackside' && r.progress > this.rigs.spots[u.shot.spot]!.s1);
  }

  /** The shots a window would like, best first. */
  private wants(state: ViewState, k: number): { subject: number; lenses: Lens[] }[] {
    const racing = state.order.filter((i) => state.racers[i]!.racing);
    const out: { subject: number; lenses: Lens[] }[] = [];
    const mine = state.players.filter((p) => racing.includes(p));
    if (mine.length > 1) {
      // A window each. If no camera has that player just now, anyone is better than a hole in the screen.
      const own = mine[k % mine.length]!;
      return [own, ...racing.filter((i) => i !== own)].map((subject) => ({ subject, lenses: ['chase', 'overhead', 'trackside'] }));
    }
    const me = mine[0];
    const leader = racing[0];
    const arriving = this.scout.arriving(state);
    if (k === 0) {
      if (arriving !== undefined) out.push({ subject: arriving, lenses: ['finish'] });
      // The marble to beat, or the one chasing you if you're winning.
      const rival = leader === me ? racing[1] : leader;
      if (rival !== undefined) out.push({ subject: rival, lenses: ['trackside', 'overhead', 'chase'] });
    }
    if (me !== undefined) out.push({ subject: me, lenses: ['eye', 'overhead', 'chase', 'trackside'] });
    for (const i of racing) out.push({ subject: i, lenses: k === 0 ? ['trackside', 'overhead'] : ['eye', 'overhead'] });
    return out;
  }

  private pick(wants: { subject: number; lenses: Lens[] }[], taken: (o: Option) => boolean): Option | undefined {
    for (const { subject, lenses } of wants) {
      for (const lens of lenses) {
        // The eye and chase views are no good in tight bends, so skip them there.
        const found = this.offers.find((o) => o.subject === subject && o.lens === lens && o.sees && o.fit > -2 && !taken(o));
        if (found) return found;
      }
    }
    return undefined;
  }

  private nameOf(shot: Shot, state: ViewState | null): string {
    const name = LENS_NAMES[shot.lens];
    if (!state || shot.lens === 'finish') return name;
    const player = state.players.indexOf(shot.subject);
    if (player >= 0) return `${name}: ${state.players.length > 1 ? `player ${player + 1}` : 'you'}`;
    return shot.subject === state.order[0] && state.racers[shot.subject]!.racing ? `${name}: leader` : name;
  }
}
