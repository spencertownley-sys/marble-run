import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { KIT, LIMITS } from '../src/app/parts.ts';
import { cm } from '../src/sim/pieces.ts';
import { loadTrack, type Track } from '../src/sim/track.ts';
import { loadTrackText, trackIds } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const all = KIT.flatMap((g) => g.kit.map((k) => k.id));
const fresh = (): Draft => new Draft('t', 'Test');
const lowest = (t: Track): number => Math.min(...t.sections.flatMap((s) => (s.kind === 'sweep' ? s.rings.map((r) => r.c[1]) : [])));
const laid = (d: Draft): Track => {
  const { track, problem } = d.lay(data);
  expect(problem).toBeNull();
  return track!;
};

test('a new draft can be raced at once', () => {
  const race = newRace(laid(fresh()), 1);
  race.runToEnd();
  expect(race.results().every((r) => r.status === 'finished')).toBe(true);
  race.dispose();
});

test.each(all)('%s: eight marbles get through it and home', (id) => {
  const d = fresh();
  d.add(id);
  const race = newRace(laid(d), 3);
  race.runToEnd();
  expect(race.escapes).toBe(0);
  expect(race.results().filter((r) => r.status === 'finished')).toHaveLength(8);
  expect(race.events.filter((e) => e.type === 'reset')).toEqual([]);
  race.dispose();
});

test('the track sits on the table however much is added', () => {
  const d = fresh();
  for (const id of ['steep', 'long', 'tower', 'funnel', 'pegs']) {
    d.add(id);
    const low = lowest(d.lay(data).track!);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(cm(4));
  }
});

test('a new piece goes after the selected one, and the finish line stays last', () => {
  const d = fresh();
  d.select(1);
  d.add('funnel');
  expect(d.selected).toBe(2);
  expect(d.parts[2]!.type).toBe('swirl_funnel');
  d.select(99);
  expect(d.parts[d.selected + 1]!.type).toBe('finish_line');
  d.select(0);
  expect(d.canRemove).toBe(false);
  d.remove();
  expect(d.parts[0]!.type).toBe('start_gate');
});

test('every change can be undone and redone', () => {
  const d = fresh();
  const was = () => JSON.stringify([d.parts, d.selected]);
  const seen = [was()];
  for (const change of [() => d.add('curve_banked_90'), () => d.turn(), () => d.tilt(1), () => d.stretch(1), () => d.remove(), () => d.add('long'), () => d.clear()]) {
    change();
    seen.push(was());
  }
  expect(new Set(seen).size).toBeGreaterThan(5);
  for (let i = seen.length - 1; i >= 0; i--) {
    expect(was()).toBe(seen[i]);
    if (i > 0) d.undo();
  }
  expect(d.canUndo).toBe(false);
  while (d.canRedo) d.redo();
  expect(was()).toBe(seen.at(-1));
  d.undo();
  d.add('short');
  expect(d.canRedo).toBe(false);
});

test('turning a piece sends the track the other way', () => {
  const end = (turn: boolean): number => {
    const d = fresh();
    d.add('curve_90');
    if (turn) d.turn();
    return d.lay(data).track!.pieces.at(-1)!.rot[1];
  };
  expect(end(true)).toBe(end(false) - 180);
});

test('track that runs into itself is laid, and the piece at fault is named', () => {
  const d = new Draft('t', 'Loop');
  for (let i = 0; i < 4; i++) {
    d.add('curve_banked_90');
    d.tilt(-1);
  }
  const { track, problem } = d.lay(data);
  expect(track).not.toBeNull();
  expect(problem?.say).toMatch(/runs into piece \d+/);
  d.undo();
  while (d.lay(data).problem && d.canUndo) d.undo();
  expect(d.lay(data).problem).toBeNull();
});

test('there is a most you can build', () => {
  const d = fresh();
  for (let i = 0; i < 120; i++) d.add('short');
  expect(d.parts.length).toBe(LIMITS.pieces);
});

test('pieces can be pushed to their limits and still make a legal file', () => {
  for (const id of all) {
    const d = fresh();
    d.add(id);
    for (const change of [() => d.tilt(1), () => d.tilt(-1), () => d.stretch(1), () => d.stretch(-1)]) {
      for (let i = 0; i < 40; i++) change();
      const { text, track } = d.lay(data);
      expect(track, `${id} after ${String(change)}`).not.toBeNull();
      expect(() => loadTrack(text, data)).not.toThrow();
    }
  }
});

test('a saved draft opens as it was, and so does every built-in level', () => {
  const d = fresh();
  d.add('pegs');
  d.add('spiral');
  const again = Draft.open('t', d.lay(data).text, data);
  expect(again.parts.map((p) => p.type)).toEqual(d.parts.map((p) => p.type));
  expect(again.lay(data).text).toBe(d.lay(data).text);
  for (const id of trackIds()) {
    const level = Draft.open('x', loadTrackText(id), data);
    const was = loadTrack(loadTrackText(id), data);
    const { track, problem } = level.lay(data);
    // The house is a real one, two floors tall. That is more than a player's own track may be.
    if (id === 'house-run') expect(problem?.say).toMatch(/too tall|too long/i);
    else expect(problem, id).toBeNull();
    expect(track!.endS, id).toBeCloseTo(was.endS, 1);
  }
});
