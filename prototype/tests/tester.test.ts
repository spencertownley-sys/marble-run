import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { LIMITS } from '../src/app/parts.ts';
import { Shelf } from '../src/app/shelf.ts';
import { Tester, type Report } from '../src/app/tester.ts';
import { data, newRace, RAPIER } from './fixtures.ts';

function check(d: Draft): Report {
  const t = new Tester(RAPIER, data, LIMITS.heightCm);
  t.start(d.lay(data).track!);
  for (let i = 0; i < 4000 && t.report.busy; i++) t.work(5, () => performance.now());
  expect(t.report.busy).toBe(false);
  return t.report;
}

test('a good track gets a time and a difficulty', () => {
  const r = check(new Draft('t', 'Good'));
  expect(r.problem).toBeNull();
  expect(r.seconds).toBeGreaterThan(3);
  expect(r.tier).toBe('Simple');
});

test('more kinds of trouble make a harder track', () => {
  const d = new Draft('t', 'Busy');
  for (const id of ['pegs', 'spinner', 'funnel', 'gravel', 'steep', 'spiral']) d.add(id);
  const r = check(d);
  expect(r.problem).toBeNull();
  expect(r.tier).not.toBe('Simple');
});

test('a place where marbles stop is found and named', () => {
  const d = new Draft('t', 'Uphill');
  d.select(2);
  d.add('long');
  d.parts[3]!.settings = { length: 120, slopeIn: -4, slopeOut: -6 };
  const r = check(d);
  expect(r.problem).toEqual({ piece: 3, say: expect.stringMatching(/stop here/) });
});

test('a place where marbles fly off is found and named', () => {
  const d = new Draft('t', 'Too fast');
  d.select(1);
  for (let i = 0; i < 8; i++) {
    d.add('steep');
    for (let k = 0; k < 12; k++) d.tilt(1);
  }
  d.add('curve_90');
  const curve = d.selected;
  for (let k = 0; k < 6; k++) d.stretch(-1);
  const r = check(d);
  expect(r.problem?.say).toMatch(/fly off here/);
  expect(Math.abs(r.problem!.piece - curve)).toBeLessThanOrEqual(1);
});

test('a test marble can start part-way down', () => {
  const d = new Draft('t', 'Part');
  d.add('funnel');
  d.add('long');
  const track = d.lay(data).track!;
  const at = track.checkpoints.find((c) => c.ring.piece === 5)!;
  const race = newRace(track, 1, { racers: [{ name: 'a', marble: 'steady' }] });
  const late = new (race.constructor as typeof import('../src/sim/race.ts').Race)(RAPIER, data, track, { ...race.setup, from: 5 });
  expect(late.progressOf(0)).toBeCloseTo(at.s, 1);
  late.runToEnd();
  expect(late.results()[0]!.status).toBe('finished');
  race.dispose();
  late.dispose();
});

test('the shelf keeps tracks, newest first, and survives junk and a browser that refuses', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const s = new Shelf(store);
  s.put({ id: 'a', name: 'My track', text: '1' });
  s.put({ id: 'b', name: s.freeName(), text: '2' });
  s.put({ id: 'a', name: 'My track', text: '3' });
  expect(new Shelf(store).tracks.map((t) => [t.id, t.name, t.text])).toEqual([['a', 'My track', '3'], ['b', 'My track 2', '2']]);
  s.remove('a');
  expect(new Shelf(store).tracks.map((t) => t.id)).toEqual(['b']);
  for (const junk of ['{', '7', '[null, {"id":3}]']) expect(new Shelf({ ...store, getItem: () => junk }).tracks).toEqual([]);
  const refuses = new Shelf({ getItem: () => null, setItem: () => { throw new Error('full'); } });
  refuses.put({ id: 'c', name: 'x', text: '' });
  expect([refuses.keeps, refuses.tracks.length]).toEqual([false, 1]);
});
