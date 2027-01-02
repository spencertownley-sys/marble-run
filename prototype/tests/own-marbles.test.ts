import { expect, test } from 'vitest';
import { blankMarble, canGive, give, isOwn, leftOver, lineUp, readMarble, strongest, writeMarble } from '../src/app/marbles.ts';
import { Shelf } from '../src/app/shelf.ts';
import type { MarbleDef, Stats } from '../src/sim/data.ts';
import { data, newRace, testTrack } from './fixtures.ts';

const starters = data.marbles;
const own = (stats: Stats, id = 'own-1'): MarbleDef => ({ ...blankMarble(id), name: 'Mine', stats });
const even: Stats = { heft: 3, roll: 3, grip: 3, bounce: 3 };

test('a new marble spends every point', () => {
  const m = blankMarble('own-1');
  expect(leftOver(m.stats)).toBe(0);
  expect(isOwn(m)).toBe(true);
  expect(starters.some(isOwn)).toBe(false);
});

test('points move one at a time, and there are never more than twelve', () => {
  const s = { ...even };
  expect(canGive(s, 'heft', 1)).toBe(false);
  give(s, 'roll', -1);
  expect(leftOver(s)).toBe(1);
  give(s, 'heft', 1);
  give(s, 'heft', 1);
  expect(s).toEqual({ heft: 4, roll: 2, grip: 3, bounce: 3 });
  for (let i = 0; i < 9; i++) give(s, 'roll', -1);
  expect(s.roll).toBe(1);
  for (let i = 0; i < 9; i++) give(s, 'heft', 1);
  expect(s.heft).toBe(5);
});

test('a saved marble comes back the same', () => {
  const m = own({ heft: 1, roll: 5, grip: 1, bounce: 5 });
  expect(readMarble('own-1', writeMarble(m))).toEqual(m);
});

test('a saved marble that breaks the rules is not used', () => {
  const good = JSON.parse(writeMarble(own(even))) as Record<string, unknown>;
  const bad = [
    { stats: { heft: 5, roll: 5, grip: 5, bounce: 5 } }, { stats: { heft: 6, roll: 2, grip: 2, bounce: 2 } }, { stats: { heft: 3.5, roll: 2.5, grip: 3, bounce: 3 } },
    { stats: null }, { look: { base: 'red', swirl: '#ffffff', pattern: 'band' } }, { look: { base: '#ffffff', swirl: '#ffffff', pattern: 'constructor' } }, { name: 7 },
  ];
  for (const change of bad) expect(readMarble('own-1', JSON.stringify({ ...good, ...change }))).toBeNull();
  expect(readMarble('own-1', 'not json')).toBeNull();
  expect(readMarble('own-1', 'null')).toBeNull();
});

test('a starter keeps its own place in the line-up', () => {
  const { field, racers } = lineUp(starters, [...starters], [{ marble: 3 }, { marble: 0 }]);
  expect(field).toEqual(starters);
  expect(racers).toEqual([{ marble: 3 }, { marble: 0 }]);
});

test('a player’s own marble takes the place of the starter most like it', () => {
  const mine = own({ heft: 5, roll: 4, grip: 1, bounce: 2 });
  const { field, racers } = lineUp(starters, [...starters, mine], [{ marble: 8 }]);
  const at = racers[0]!.marble;
  expect(['cannonball', 'slick']).toContain(starters[at]!.id);
  expect(field[at]).toBe(mine);
  expect(field).toHaveLength(8);
  expect(field.filter((m, i) => m !== starters[i])).toHaveLength(1);
});

test('two players can both bring their own, and nobody’s pick is benched', () => {
  const roster = [...starters, own(even, 'own-1'), own(even, 'own-2')];
  const both = lineUp(starters, roster, [{ marble: 8 }, { marble: 9 }]);
  expect(new Set(both.racers.map((r) => r.marble)).size).toBe(2);
  expect(both.racers.map((r) => both.field[r.marble]!.id)).toEqual(['own-1', 'own-2']);
  const steady = lineUp(starters, roster, [{ marble: 8 }, { marble: 0 }]);
  expect(steady.field[0]!.id).toBe('steady');
  expect(steady.field[steady.racers[0]!.marble]!.id).toBe('own-1');
});

test('the line-up races, with the player’s marble in it', () => {
  const { field, racers } = lineUp(starters, [...starters, own({ heft: 1, roll: 1, grip: 5, bounce: 5 })], [{ marble: 8 }]);
  const race = newRace(testTrack(), 4, { data: { ...data, marbles: field }, racers: field.map((m) => ({ name: m.name, marble: m.id })) });
  race.runToEnd();
  expect(race.setup.racers[racers[0]!.marble]!.name).toBe('Mine');
  expect(race.results().every((r) => r.status === 'finished')).toBe(true);
  race.dispose();
});

test('the strongest stats are named', () => {
  expect(strongest({ heft: 1, roll: 5, grip: 1, bounce: 5 })).toEqual(['roll', 'bounce']);
  expect(strongest(even)).toEqual([]);
});

test('marbles and tracks are kept apart', () => {
  const held = new Map<string, string>();
  const store = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) };
  new Shelf(store).put({ id: 't', name: 'Track', text: 'x' });
  new Shelf(store, 'marbles').put({ id: 'm', name: 'Marble', text: 'y' });
  expect(new Shelf(store).tracks.map((t) => t.id)).toEqual(['t']);
  expect(new Shelf(store, 'marbles').tracks.map((t) => t.id)).toEqual(['m']);
});
