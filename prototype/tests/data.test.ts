import { expect, test } from 'vitest';
import { loadGameData } from '../tools/node-data.ts';

const data = loadGameData();
const STATS = ['heft', 'roll', 'grip', 'bounce'] as const;

test('there are 8 starter marbles with unique names', () => {
  expect(data.marbles).toHaveLength(8);
  expect(new Set(data.marbles.map((m) => m.id)).size).toBe(8);
});

test('every marble spends exactly 12 points, 1 to 5 on each stat', () => {
  for (const m of data.marbles) {
    const levels = STATS.map((s) => m.stats[s]);
    expect(levels.reduce((a, b) => a + b, 0), m.id).toBe(data.stats.pointsPerMarble);
    expect(levels.every((l) => Number.isInteger(l) && l >= 1 && l <= 5), m.id).toBe(true);
  }
  expect(data.stats.pointsPerMarble).toBe(12);
});

test('each stat has five levels that move in one direction', () => {
  const rising = (a: number[]) => a.every((v, i) => i === 0 || v > a[i - 1]!);
  const { massGrams, rollingResistance, friction, restitution } = data.stats.levels;
  for (const a of [massGrams, rollingResistance, friction, restitution]) expect(a).toHaveLength(5);
  expect(rising(massGrams)).toBe(true);
  expect(rising([...rollingResistance].reverse())).toBe(true);
  expect(rising(friction)).toBe(true);
  expect(rising(restitution)).toBe(true);
});

test('all six boosts are listed and players start with three', () => {
  expect(data.boosts.list.map((b) => b.id)).toEqual([
    'tailwind', 'grip', 'bounce_save', 'anchor', 'featherweight', 'gate_call',
  ]);
  expect(data.boosts.list.filter((b) => b.starter).map((b) => b.id)).toEqual([
    'tailwind', 'grip', 'bounce_save',
  ]);
});
