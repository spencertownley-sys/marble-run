import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { levelOf } from '../src/app/levels.ts';
import { loadTrackText, trackIds } from '../tools/node-data.ts';
import { data } from './fixtures.ts';

const builtIn = trackIds().map((id) => levelOf(id, loadTrackText(id), false, data)!);
const dots = (text: string): Record<string, number> => Object.fromEntries(levelOf('x', text, true, data)!.traits.map((t) => [t.name, t.dots]));

test('every built-in level has what the picker needs', () => {
  expect(new Set(builtIn.map((l) => l.name)).size).toBe(builtIn.length);
  for (const l of builtIn) {
    expect(l.problem, l.name).toBeNull();
    expect(l.about.length, l.name).toBeGreaterThan(20);
    expect(l.seconds, l.name).toBeGreaterThan(10);
    for (const t of l.traits) expect([1, 2, 3, 4, 5]).toContain(t.dots);
    expect(l.outline.box.every(Number.isFinite)).toBe(true);
  }
});

test('no two built-in levels look the same on the picker', () =>
  expect(new Set(builtIn.map((l) => l.traits.map((t) => t.dots).join())).size).toBe(builtIn.length));

test.each([['Steep', 'steep'], ['Curves', 'curve_banked_180'], ['Bumps', 'pegs'], ['Traffic', 'spinner']])('more of it means more dots: %s', (trait, piece) => {
  const d = new Draft('t', 'Test');
  const before = dots(d.lay(data).text)[trait]!;
  for (let i = 0; i < 4; i++) {
    d.add(piece);
    if (piece === 'steep') for (let k = 0; k < 4; k++) d.tilt(1);
  }
  expect(dots(d.lay(data).text)[trait]!).toBeGreaterThan(before);
});

test('a track with a clash says so, and junk is left off the list', () => {
  const d = new Draft('t', 'Loop');
  for (let i = 0; i < 4; i++) {
    d.add('curve_banked_90');
    d.tilt(-1);
  }
  expect(levelOf('x', d.lay(data).text, true, data)?.problem).toMatch(/runs into/);
  expect(levelOf('x', '{"format":1}', false, data)).toBeNull();
});
