/**
 * Runs one race with one racer under test, then splits it: the same race up to a press, then on from there.
 * A split is exactly the race you would get by running from the start, because a copied race carries on bit for bit.
 * tests/timing.test.ts checks that.
 */
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { PLAYABLE } from '../src/sim/boosts.ts';
import { Bots, computerRacers, type Plan } from '../src/sim/bots.ts';
import type { GameData } from '../src/sim/data.ts';
import { Race } from '../src/sim/race.ts';
import type { Track } from '../src/sim/track.ts';

await RAPIER.init();

export interface Setup {
  race: Race;
  bots: Bots;
  /** Which racer is under test. */
  me: number;
}

/** The pairs a player can pick. */
export const LOADOUTS: [string, string][] = PLAYABLE.flatMap((a, i) => PLAYABLE.slice(i + 1).map((b): [string, string] => [a, b]));
/** Takes each marble and each pair of boosts in turn, so every test covers all of them evenly. */
export const marbleFor = (seed: number): number => seed % 8;
export const loadoutFor = (seed: number): [string, string] => LOADOUTS[Math.floor(seed / 8) % LOADOUTS.length]!;

export function setUp(data: GameData, track: Track, seed: number, plan: Plan, boosts: string[] = loadoutFor(seed), alone = false): Setup {
  const everyone = computerRacers(data, seed);
  const field = alone ? [everyone[marbleFor(seed)]!] : everyone;
  const me = alone ? 0 : marbleFor(seed);
  const racers = field.map((r, i) => (i === me ? { ...r, boosts } : r));
  const plans: Plan[] = field.map((r, i) => (i === me ? plan : { habit: r.habit }));
  const race = new Race(RAPIER, data, track, { seed, racers, record: false });
  return { race, bots: new Bots(data, seed, plans, track.typicalSeconds), me };
}

export const winnerOf = (race: Race): number => {
  const first = race.standings()[0]!;
  return race.secondsOf(first) === null ? -1 : first;
};

export function tick(s: Setup): void {
  s.bots.act(s.race);
  s.race.step();
}

/** Lets a press play out. False means the boost never touched the marble, so the race is the one without it. */
export function pressMattered(s: Setup, slot: number): boolean {
  while (!s.race.done && s.race.slots(s.me)[slot]!.left > 0) {
    tick(s);
    if (s.race.slots(s.me)[slot]!.did > 0) return true;
  }
  return false;
}

/** How a race went for the racer under test. */
export interface Outcome {
  won: boolean;
  /** Seconds ahead of the best rival, below zero if behind. Only measured when asked for. */
  margin: number;
}

/** Runs on until someone wins, or until the margin is known too. */
export function toOutcome(s: Setup, margin: boolean): Outcome {
  const { race, me } = s;
  const rival = (): number | null => {
    const r = race.standings().find((i) => i !== me);
    return r === undefined ? null : race.secondsOf(r);
  };
  while (!race.done && winnerOf(race) < 0) tick(s);
  const won = winnerOf(race) === me;
  if (!margin) return { won, margin: 0 };
  while (!race.done && race.statusOf(me) === 'racing') tick(s);
  while (!race.done && rival() === null) tick(s);
  return { won, margin: (rival() ?? 99) - (race.secondsOf(me) ?? 99) };
}

/** Presses one slot at every whole second of its own copy of the race. The other slot keeps its random second. */
export function sweep(data: GameData, track: Track, seed: number, slot: number, seconds: number, margin: boolean): Outcome[] {
  const never = 1e9;
  const trunk = setUp(data, track, seed, { habit: 'clock', times: slot === 0 ? [never, undefined] : [undefined, never] });
  const splits: (Outcome | null)[] = [];
  for (let t = 0; t <= seconds; t++) {
    while (!trunk.race.done && winnerOf(trunk.race) < 0 && trunk.race.time < t - 1e-9) tick(trunk);
    if (winnerOf(trunk.race) >= 0 || trunk.race.statusOf(trunk.me) !== 'racing') break;
    const copy: Setup = { race: trunk.race.fork(), bots: trunk.bots.fork(), me: trunk.me };
    copy.race.press(copy.me, slot);
    splits.push(pressMattered(copy, slot) ? toOutcome(copy, margin) : null);
    copy.race.dispose();
  }
  const plain = toOutcome(trunk, margin);
  trunk.race.dispose();
  return Array.from({ length: seconds + 1 }, (_, t) => splits[t] ?? plain);
}

/** The same race played by several different hands. Each copy starts at that hand's first press. */
export function compare(data: GameData, track: Track, seed: number, plans: Plan[], margin: boolean): Outcome[] {
  const trunk = setUp(data, track, seed, { habit: 'none' });
  const { me } = trunk;
  const hands = plans.map((p) => trunk.bots.withPlan(me, p));
  const out: (Outcome | undefined)[] = plans.map(() => undefined);
  const waiting = new Set(plans.keys());
  while (!trunk.race.done && winnerOf(trunk.race) < 0 && waiting.size > 0) {
    for (const h of waiting) {
      // Each hand watches every step, so its racers' reactions are the same as in a race of its own.
      if (hands[h]!.wants(trunk.race, me).length === 0) continue;
      const copy: Setup = { race: trunk.race.fork(), bots: hands[h]!.fork(), me };
      copy.bots.catchUpWith(trunk.bots, me);
      out[h] = toOutcome(copy, margin);
      copy.race.dispose();
      waiting.delete(h);
    }
    tick(trunk);
  }
  const plain = waiting.size > 0 ? toOutcome(trunk, margin) : null;
  trunk.race.dispose();
  return out.map((o) => o ?? plain!);
}

/** A clock racer's plan for the boosts it carries. */
export const clockPlan = (seed: number, secondFor: Record<string, number>): Plan => ({
  habit: 'clock', times: loadoutFor(seed).map((b) => secondFor[b]),
});
