/**
 * Picks the main shot. Pure decisions: it is told what each camera could show and says which one to use.
 * No Three.js here, so the rules can be tested without a screen.
 */
import type { ViewState } from '../app/contract.ts';
import { cm } from '../sim/pieces.ts';
import { Rng } from '../sim/rng.ts';
import type { Track } from '../sim/track.ts';

export type Lens = 'overhead' | 'trackside' | 'chase' | 'eye' | 'finish';
/** The order the camera button goes through. */
export const LENSES: readonly Lens[] = ['overhead', 'trackside', 'chase', 'eye', 'finish'];

export interface Shot {
  lens: Lens;
  /** The marble it follows. */
  subject: number;
  /** Which trackside camera. -1 for the rest. */
  spot: number;
}

/** A shot the director could cut to right now. */
export interface Option extends Shot {
  /** The subject is in the picture with nothing in the way. */
  sees: boolean;
  /** Players' marbles in the picture. */
  shows: number[];
  /** Which way it looks along and across the track under its subject. */
  facing: Facing;
  /** How well this kind of camera suits this bit of track. About 0 to 4. */
  fit: number;
}
export type Facing = readonly [along: number, across: number];

/** How the shot on air looks right now. */
export interface OnAir {
  sees: boolean;
  facing: Facing;
}

export const RULES = {
  lookEvery: 0.5,
  minHold: 2.5,
  playerHold: 6,
  /** A shot starts to feel long after this. */
  longHold: 7,
  /** How much better a new shot must be: normally, and to break the minimum hold. */
  better: 0.75,
  bigger: 5,
  /** World meters before the line where the finish camera takes over. */
  finishZone: 6,
  /** The subject may be hidden this long before we cut away, and this long before we leave a player for a rival. */
  lostFor: 0.55,
  lostForRival: 1.3,
};
const SCORE = {
  closePair: 3, leadChange: 3, obstacle: 1.5, boosting: 1.5, most: 5, finish: 9, player: 2, leader: 0.5,
  finishLens: 7, playerShown: 8, playerShownAfter: 5, bothShown: 2.5, waiting: 1.5, stale: 0.6, mood: 1,
};
/** Two marbles are close when the gap between them is under one marble-width. */
const CLOSE = cm(0.8) * 4;
const FINISH_RUN = 14;
const BOOSTS = 2;

/** The finish camera is one fixed shot, whoever is coming. */
export const same = (a: Shot, b: Shot): boolean => a.lens === b.lens && (a.lens === 'finish' || (a.subject === b.subject && a.spot === b.spot));

/** True if cutting between these two would seem to turn the race around. */
export const opposite = (a: Facing, b: Facing): boolean => a[0] * b[0] + a[1] * b[1] < -0.7;

export class Director {
  shot: Shot | null = null;
  /** Real seconds on this shot. */
  held = 0;
  cuts = 0;
  private readonly track: Pick<Track, 'features' | 'finishS'>;
  private rng: Rng;
  private clock = 0;
  private lookedAt = -1;
  private lostFor = 0;
  private manualUntil = -1;
  private presses = 0;
  private asked: Shot | null = null;
  /** A little chance for each kind of camera, drawn again at every cut, so no two races look the same. */
  private mood: number[] = [];
  private readonly ledAt = new Map<number, number>();
  private readonly homeAt = new Map<number, number>();
  private readonly used = new Map<number, number>();

  constructor(track: Pick<Track, 'features' | 'finishS'>, seed: number) {
    this.track = track;
    this.rng = new Rng(seed, 6);
    this.feel();
  }

  reset(seed: number): void {
    this.rng = new Rng(seed, 6);
    this.shot = this.asked = null;
    this.held = this.cuts = this.clock = this.lostFor = this.presses = 0;
    this.lookedAt = this.manualUntil = -1;
    this.ledAt.clear();
    this.homeAt.clear();
    this.used.clear();
    this.feel();
  }

  /** Keeps up with what happened while another shot, such as the photo finish, was on. */
  note(state: ViewState): void {
    this.remember(state);
  }

  /** True while the player's own choice is on air. */
  get manual(): boolean {
    return this.clock < this.manualUntil;
  }

  /** The player asked for the next camera. */
  next(): void {
    this.presses++;
  }

  /** The player asked for this exact shot. */
  take(shot: Shot): void {
    this.asked = shot;
  }

  /** This player is racing and may still have a boost to use, so they need to see their marble. */
  waiting(state: ViewState, player: number): boolean {
    return state.racers[player]!.racing && (this.used.get(player) ?? 0) < BOOSTS;
  }

  /** Call once a frame. `look` lists every shot on offer, and is only asked when there is something to decide. */
  update(state: ViewState, onAir: OnAir | null, look: () => Option[]): Shot | null {
    this.clock += state.dt;
    this.held += state.dt;
    this.remember(state);
    this.lostFor = onAir && !onAir.sees ? this.lostFor + state.dt : 0;
    if (this.asked || this.presses > 0) {
      this.obey(state, look());
    } else if (!this.shot || this.lostFor > RULES.lostFor || this.clock - this.lookedAt >= RULES.lookEvery - 1e-6) {
      this.lookedAt = this.clock;
      this.decide(state, onAir, look());
    }
    return this.shot;
  }

  /** How much one marble is worth watching right now. */
  interest(state: ViewState, i: number): number {
    const r = state.racers[i]!;
    const own = state.players.includes(i) ? SCORE.player : 0;
    const home = this.homeAt.get(i);
    if (!r.racing) return home !== undefined && this.clock - home < 1.2 ? own + this.finishWorth(state, i) : own;
    let score = 0;
    if (i === state.order.find((k) => state.racers[k]!.racing)) score += SCORE.leader;
    if (state.racers.some((o, k) => k !== i && o.racing && Math.abs(o.progress - r.progress) < CLOSE)) score += SCORE.closePair;
    if (this.clock - (this.ledAt.get(i) ?? -9) < 1) score += SCORE.leadChange;
    if (r.boosting) score += SCORE.boosting;
    const ahead = this.track.features.find((f) => f.s0 > r.progress);
    if (ahead && ahead.s0 - r.progress < Math.max(2, r.speed)) score += SCORE.obstacle;
    const left = this.track.finishS - r.progress;
    return own + Math.min(score, SCORE.most) + this.finishWorth(state, i) * Math.max(0, 1 - Math.max(0, left - RULES.finishZone) / FINISH_RUN);
  }

  private mine(state: ViewState, i: number): boolean {
    return state.players.includes(i) && state.racers[i]!.racing;
  }

  /** Someone else's finish counts for less while a player is still racing. A small window shows it instead. */
  private finishWorth(state: ViewState, i: number): number {
    const busy = !state.players.includes(i) && state.players.some((p) => state.racers[p]!.racing);
    return busy ? SCORE.finish / 4 : SCORE.finish;
  }

  private score(state: ViewState, o: Option): number {
    let score = this.interest(state, o.subject) + o.fit + this.mood[LENSES.indexOf(o.lens)]!;
    const waiting = state.players.filter((p) => this.waiting(state, p));
    const racing = state.players.filter((p) => state.racers[p]!.racing);
    // With two players, either one will do: the small windows always show both.
    const must = state.players.length > 1 || waiting.length === 0 ? racing : waiting;
    if (state.players.length > 1 && waiting.includes(o.subject)) score += SCORE.waiting;
    // A shot that follows a rival may lose the player at any moment, so it doesn't count as showing them.
    const shown = (p: number): boolean => o.shows.includes(p) && (p === o.subject || o.lens === 'finish');
    if (must.length > 0 && !must.some(shown)) score -= waiting.length > 0 ? SCORE.playerShown : SCORE.playerShownAfter;
    if (o.shows.length > 1) score += SCORE.bothShown;
    if (o.lens === 'finish' && this.track.finishS - state.racers[o.subject]!.progress < RULES.finishZone) {
      score += SCORE.finishLens * (this.finishWorth(state, o.subject) / SCORE.finish);
    }
    // The finish camera may hold for as long as marbles keep coming.
    if (this.shot && same(o, this.shot) && o.lens !== 'finish') score -= Math.max(0, this.held - RULES.longHold) * SCORE.stale;
    return score;
  }

  private decide(state: ViewState, onAir: OnAir | null, options: Option[]): void {
    let now = this.shot && options.find((o) => same(o, this.shot!));
    const lost = this.lostFor > RULES.lostFor || !now;
    if (now && !lost) {
      // Something passing in front for an instant doesn't make it a bad shot.
      const steady: Option = { ...now, sees: true, shows: state.players.filter((p) => (p === now!.subject && now!.lens !== 'eye') || now!.shows.includes(p)) };
      options = options.map((o) => (o === now ? steady : o));
      now = steady;
    }
    if (this.manual && this.shot) {
      // Keep the camera the player chose. A fixed one hands over to its neighbor.
      if (now?.sees) return;
      const { lens, subject } = this.shot;
      const handover = options.filter((o) => o.sees && o.lens === lens && o.subject === subject);
      if (handover.length > 0) this.cut(this.best(state, handover));
      return;
    }
    const seen = options.filter((o) => o.sees);
    if (seen.length === 0) return;
    let pick = this.best(state, lost ? seen.filter((o) => o !== now) : seen);
    if (!pick || pick === now) return;
    // A player dropping through a funnel is only gone for a moment. Wait for them.
    if (lost && this.shot && this.mine(state, this.shot.subject) && pick.subject !== this.shot.subject && this.lostFor < RULES.lostForRival) return;
    if (this.shot && now && !lost) {
      const margin = this.score(state, pick) - this.score(state, now);
      if (margin < RULES.better) return;
      if (this.held < RULES.minHold && (margin < RULES.bigger || now.lens === 'finish')) return;
      if (margin < RULES.bigger && this.finishSoon(state, this.shot)) return;
      const busy = this.shot.lens === 'finish' || state.racers[this.shot.subject]!.racing;
      if (busy && pick.lens !== 'finish' && this.finishSoon(state, pick)) return;
    }
    if (this.shot && onAir && this.turns(onAir, pick)) pick = this.bridge(state, onAir, pick, options);
    if (pick && !(this.shot && same(pick, this.shot))) this.cut(pick);
  }

  /** From above, left and right don't matter, so those shots may follow or come before anything. */
  private turns(onAir: OnAir, to: Option): boolean {
    return this.shot!.lens !== 'overhead' && to.lens !== 'overhead' && opposite(onAir.facing, to.facing);
  }

  /** Something to cut to when the best shot would turn the race around: from above if possible. */
  private bridge(state: ViewState, onAir: OnAir, pick: Option, options: Option[]): Option | undefined {
    const above = options.filter((o) => o.lens === 'overhead');
    return above.find((o) => o.sees && o.subject === pick.subject)
      ?? this.best(state, options.filter((o) => o.sees && !this.turns(onAir, o)))
      ?? above.find((o) => o.subject === pick.subject);
  }

  /** The finish camera is about to take over, so don't start something that would be cut short. */
  private finishSoon(state: ViewState, shot: Shot): boolean {
    const r = state.racers[shot.subject]!;
    // Below zero once it is already there.
    const wait = (this.track.finishS - RULES.finishZone - r.progress) / Math.max(r.speed, 1);
    return r.racing && wait < RULES.minHold;
  }

  private best(state: ViewState, options: Option[]): Option | undefined {
    let best: Option | undefined;
    let top = -Infinity;
    for (const o of options) {
      const score = this.score(state, o);
      if (score <= top) continue;
      top = score;
      best = o;
    }
    return best;
  }

  /** Does what the player asked, whatever the other rules say. */
  private obey(state: ViewState, options: Option[]): void {
    if (this.asked) this.cut(this.asked);
    const star = state.players.includes(this.shot?.subject ?? -1) ? this.shot!.subject : state.players[0] ?? this.shot?.subject ?? state.order[0]!;
    for (; this.presses > 0; this.presses--) {
      const from = LENSES.indexOf(this.shot?.lens ?? 'finish');
      for (let k = 1; k < LENSES.length; k++) {
        const lens = LENSES[(from + k) % LENSES.length]!;
        const pick = this.best(state, options.filter((o) => o.sees && o.lens === lens && (o.subject === star || lens === 'finish')));
        if (!pick) continue;
        this.cut(pick);
        break;
      }
    }
    this.asked = null;
    this.manualUntil = this.clock + RULES.playerHold;
    this.lookedAt = this.clock;
  }

  private cut(to: Shot | undefined): void {
    if (!to) return;
    if (this.shot) this.cuts++;
    this.shot = { lens: to.lens, subject: to.subject, spot: to.spot };
    this.held = this.lostFor = 0;
    this.feel();
  }

  private feel(): void {
    this.mood = LENSES.map(() => this.rng.range(0, SCORE.mood));
  }

  private remember(state: ViewState): void {
    for (const e of state.events) {
      if (e.type === 'lead_change') this.ledAt.set(e.racer, this.clock);
      if (e.type === 'finish') this.homeAt.set(e.racer, this.clock);
      if (e.type === 'boost_used') this.used.set(e.racer, (this.used.get(e.racer) ?? 0) + 1);
    }
  }
}
