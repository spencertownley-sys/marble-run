/** Marbles the player designs: the same 12 points as every other marble, split and painted their way. No display code. */
import statData from '../../../data/stats.json' with { type: 'json' };
import type { MarbleDef, StatName, Stats } from '../sim/data.ts';
import type { Player } from './contract.ts';

export const STATS: readonly StatName[] = ['heft', 'roll', 'grip', 'bounce'];
export const POINTS = statData.pointsPerMarble;
export const LEAST = 1;
export const MOST = statData.levels.massGrams.length;
export const PATTERNS = ['band', 'dots', 'stripes', 'swirl'] as const;
export const LONGEST_NAME = 12;

const OWN = 'own-';
export const newMarbleId = (): string => OWN + crypto.randomUUID();
export const isOwn = (m: Pick<MarbleDef, 'id'>): boolean => m.id.startsWith(OWN);

export const blankMarble = (id: string): MarbleDef => ({
  id, name: '', goodAt: '', stats: { heft: 3, roll: 3, grip: 3, bounce: 3 }, look: { base: '#16a394', swirl: '#ffe08a', pattern: 'swirl' },
});

export const leftOver = (s: Stats): number => POINTS - STATS.reduce((sum, k) => sum + s[k], 0);
export const canGive = (s: Stats, stat: StatName, way: 1 | -1): boolean =>
  way > 0 ? s[stat] < MOST && leftOver(s) > 0 : s[stat] > LEAST;
/** Moves one point between a stat and the pile of spare ones. */
export function give(s: Stats, stat: StatName, way: 1 | -1): void {
  if (canGive(s, stat, way)) s[stat] += way;
}

/** The stats it has most of, or none if they are all alike. */
export function strongest(s: Stats): StatName[] {
  const top = Math.max(...STATS.map((k) => s[k]));
  const best = STATS.filter((k) => s[k] === top);
  return best.length === STATS.length ? [] : best;
}

export const writeMarble = ({ name, stats, look }: MarbleDef): string => JSON.stringify({ name, stats, look });

/** Anything could be in the browser's storage, so a marble that breaks a rule is left out. */
export function readMarble(id: string, text: string): MarbleDef | null {
  try {
    const { name, stats, look } = JSON.parse(text) as MarbleDef;
    const sound = STATS.every((k) => Number.isInteger(stats[k]) && stats[k] >= LEAST && stats[k] <= MOST) && leftOver(stats) === 0;
    const color = (c: unknown): boolean => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
    const painted = color(look.base) && color(look.swirl) && (PATTERNS as readonly string[]).includes(look.pattern);
    if (!id.startsWith(OWN) || typeof name !== 'string' || !sound || !painted) return null;
    return {
      id, name: name.trim().slice(0, LONGEST_NAME) || 'Mine', goodAt: '',
      stats: { heft: stats.heft, roll: stats.roll, grip: stats.grip, bounce: stats.bounce }, look: { base: look.base, swirl: look.swirl, pattern: look.pattern },
    };
  } catch {
    return null;
  }
}

const apart = (a: Stats, b: Stats): number => STATS.reduce((sum, k) => sum + Math.abs(a[k] - b[k]), 0);

/**
 * Who races. There are always eight, so a player's own marble takes the place of the starter most like it, and the rest
 * of the field stays as varied as ever. `roster` is everything on the picker, and `picks` point into it. `racers` are
 * the same players, pointing into the field.
 */
export function lineUp(starters: readonly MarbleDef[], roster: readonly MarbleDef[], picks: readonly Player[]): { field: MarbleDef[]; racers: Player[] } {
  const field = [...starters];
  const chosen = picks.map((p) => roster[p.marble] ?? starters[0]!);
  const busy = new Set(chosen.map((m) => starters.indexOf(m)).filter((i) => i >= 0));
  const racers = chosen.map((m) => {
    const starter = starters.indexOf(m);
    if (starter >= 0) return { marble: starter };
    const free = starters.map((_, i) => i).filter((i) => !busy.has(i));
    const at = free.reduce((a, b) => (apart(starters[b]!.stats, m.stats) < apart(starters[a]!.stats, m.stats) ? b : a));
    busy.add(at);
    field[at] = m;
    return { marble: at };
  });
  return { field, racers };
}
