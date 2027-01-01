/** Computer racers. They see only what a player sees: the glow on their own buttons, and the time. */
import { PLAYABLE } from './boosts.ts';
import type { GameData } from './data.ts';
import type { Race, Racer } from './race.ts';
import { Rng } from './rng.ts';

export type Habit = 'none' | 'random' | 'reading' | 'clock';

export interface Plan {
  habit: Habit;
  /** For a clock racer: the second to press each slot. */
  times?: (number | undefined)[];
}

export interface ComputerRacer extends Racer {
  habit: Habit;
  boosts: string[];
}

/** The eight starters with boosts and habits drawn from the seed. */
export function computerRacers(data: GameData, seed: number): ComputerRacer[] {
  const rng = new Rng(seed, 4);
  return data.marbles.map((m) => ({
    name: m.name,
    marble: m.id,
    boosts: rng.shuffled(PLAYABLE).slice(0, 2),
    habit: rng.next() < data.boosts.bots.readingShare ? 'reading' : 'random',
  }));
}

export class Bots {
  private plans: Plan[];
  private readonly randomTimes: number[][];
  /** When each glowing button lit up, and how long this racer takes to react. */
  private litAt: (number | null)[][];
  private readonly reactions: number[][];

  /** `raceSeconds` is how long a race on this track usually takes, so random presses spread over all of it. */
  constructor(data: GameData, seed: number, plans: Plan[], raceSeconds: number) {
    const rng = new Rng(seed, 5);
    const { reactionMin, reactionMax } = data.boosts.bots;
    this.plans = plans;
    // Every racer draws the same amount of chance whatever its habit, so changing one never changes another.
    this.randomTimes = plans.map(() => [0, 1].map(() => rng.range(0, raceSeconds)));
    this.reactions = plans.map(() => [0, 1].map(() => rng.range(reactionMin, reactionMax)));
    this.litAt = plans.map(() => [null, null]);
  }

  /** A copy for a split race. */
  fork(): Bots {
    return Object.assign(Object.create(Bots.prototype) as Bots, this, { litAt: this.litAt.map((l) => [...l]) });
  }

  /** A copy in which one racer plays differently. Everyone else's chances stay the same. */
  withPlan(racer: number, plan: Plan): Bots {
    const copy = this.fork();
    copy.plans = this.plans.map((p, i) => (i === racer ? plan : p));
    return copy;
  }

  /** Takes over what the other racers have seen so far in the same race. */
  catchUpWith(other: Bots, except: number): void {
    this.litAt = other.litAt.map((l, i) => [...(i === except ? this.litAt[i]! : l)]);
  }

  /** Call once before each step. */
  act(race: Race): void {
    for (let i = 0; i < this.plans.length; i++) for (const k of this.wants(race, i)) race.press(i, k);
  }

  /** The slots this racer would press right now. Asking twice at the same moment gives the same answer. */
  wants(race: Race, i: number): number[] {
    const { habit, times } = this.plans[i]!;
    if (habit === 'none') return [];
    const out: number[] = [];
    const slots = race.slots(i);
    for (let k = 0; k < slots.length; k++) {
      if (slots[k]!.used) continue;
      if (habit !== 'reading') {
        // A slot without a set second falls back to this racer's random one.
        if (race.time >= (times?.[k] ?? this.randomTimes[i]![k]!) - 1e-9) out.push(k);
      } else if (!race.glows(i, k)) {
        this.litAt[i]![k] = null;
      } else {
        this.litAt[i]![k] ??= race.time;
        if (race.time - this.litAt[i]![k]! >= this.reactions[i]![k]!) out.push(k);
      }
    }
    return out;
  }
}
