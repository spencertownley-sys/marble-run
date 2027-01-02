/**
 * Races a track being built, a little at a time between frames, and says how it went. One marble goes first, which
 * finds most trouble in a moment. Then all eight race, which times it and scores how eventful it is.
 */
import type { GameData } from '../sim/data.ts';
import type { Rapier } from '../sim/marble.ts';
import { Race, RESET_ESCAPED } from '../sim/race.ts';
import { pieceAt, type Track } from '../sim/track.ts';
import type { Problem } from './making.ts';

export type Tier = 'Simple' | 'Tricky' | 'Wild';

export interface Report {
  /** Still racing. What is known so far may be filled in. */
  busy: boolean;
  problem: Problem | null;
  /** How long a typical marble takes, once the whole field has raced. */
  seconds: number | null;
  tier: Tier | null;
  leadChanges: number | null;
}

const FLEW = 'Marbles fly off here. Make the way in gentler, or use a banked curve.';
const STOPPED = 'Marbles stop here. Make it steeper.';
const SEED = 7;

/** Game Design section 10.3, for the pieces this prototype has. */
export function tierOf(track: Track, leadChanges: number, mostHeightCm: number): Tier {
  const types = new Set(track.pieces.map((p) => `${p.type} ${p.material}`)).size;
  const obstacles = new Set(track.features.filter((f) => f.kind === 'pegs' || f.kind === 'spinner' || f.kind === 'funnel').map((f) => f.kind)).size
    + (track.pieces.some((p) => p.material === 'gravel') ? 1 : 0);
  const zs = track.pieces.map((p) => p.pos[2]);
  const tall = Math.min(1, (Math.max(...zs) - Math.min(...zs)) / mostHeightCm);
  const score = Math.min(24, types * 2) + Math.min(24, obstacles * 4) + Math.min(20, leadChanges * 2) + tall * 12;
  return score < 35 ? 'Simple' : score < 65 ? 'Tricky' : 'Wild';
}

export class Tester {
  report: Report = { busy: false, problem: null, seconds: null, tier: null, leadChanges: null };
  private readonly R: Rapier;
  private readonly data: GameData;
  private readonly mostHeightCm: number;
  private track: Track | null = null;
  private race: Race | null = null;
  private stage: 'one' | 'all' = 'one';
  private told = 0;

  constructor(R: Rapier, data: GameData, mostHeightCm: number) {
    this.R = R;
    this.data = data;
    this.mostHeightCm = mostHeightCm;
  }

  /** Forgets the last track and starts on this one. */
  start(track: Track): void {
    this.stop();
    this.track = track;
    this.stage = 'one';
    this.report = { busy: true, problem: null, seconds: null, tier: null, leadChanges: null };
    this.line();
  }

  stop(): void {
    this.race?.dispose();
    this.race = null;
    this.report = { ...this.report, busy: false };
  }

  /** Races for about this many milliseconds. `now` is the clock to go by. */
  work(ms: number, now: () => number): void {
    const until = now() + ms;
    while (this.race && now() < until) for (let k = 0; k < 24 && this.race; k++) this.step(this.race);
  }

  private line(): void {
    const { marbles } = this.data;
    const field = this.stage === 'one' ? marbles.slice(0, 1) : marbles;
    this.race = new Race(this.R, this.data, this.track!, { seed: SEED, racers: field.map((m) => ({ name: m.name, marble: m.id })), record: false });
    this.told = 0;
  }

  private step(race: Race): void {
    // Where everyone was: a marble that flew off has already been put back by the time we hear about it.
    const before = race.setup.racers.map((_, i) => race.progressOf(i));
    race.step();
    for (const e of race.events.slice(this.told)) {
      const flew = e.type === 'reset' && e.value === RESET_ESCAPED;
      const stopped = e.type === 'out' || (e.type === 'reset' && !flew) || (e.type === 'stuck' && this.stage === 'one');
      if (!flew && !stopped) continue;
      this.finish({ piece: pieceAt(race.track, before[e.racer]!), say: flew ? FLEW : STOPPED });
      return;
    }
    this.told = race.events.length;
    if (!race.done) return;
    if (this.stage === 'one') {
      race.dispose();
      this.stage = 'all';
      this.line();
      return;
    }
    const times = race.results().flatMap((r) => (r.seconds === null ? [] : [r.seconds]));
    this.report.seconds = times[times.length >> 1] ?? null;
    this.report.leadChanges = race.leadChanges;
    this.report.tier = tierOf(race.track, race.leadChanges, this.mostHeightCm);
    this.finish(null);
  }

  private finish(problem: Problem | null): void {
    this.report = { ...this.report, problem };
    this.stop();
  }
}
