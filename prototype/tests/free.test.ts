import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { FreeDraft, type End } from '../src/app/free.ts';
import { openMaking } from '../src/app/open.ts';
import { KIT, LIMITS } from '../src/app/parts.ts';
import { cm } from '../src/sim/pieces.ts';
import { Race } from '../src/sim/race.ts';
import { loadTrack, type Track } from '../src/sim/track.ts';
import { loadTrackText, trackIds } from '../tools/node-data.ts';
import { data, RAPIER } from './fixtures.ts';

const fresh = (): FreeDraft => new FreeDraft('t', 'Test');
const end = (d: FreeDraft, kind: End['kind'], run: number): End => d.ends().find((e) => e.kind === kind && e.run === run)!;
/** Where each piece begins, in centimeters. */
const places = (t: Track): number[][] => t.pieces.map((p) => p.pos.map((v) => Math.round(v * 10) / 10));

test('a new free build is a gate and a finish line, apart and not yet raceable', () => {
  const { track, course, problem, todo } = fresh().lay(data);
  expect(track!.pieces.map((p) => p.type)).toEqual(['start_gate', 'finish_line']);
  expect(course).toBeNull();
  expect(problem).toBeNull();
  expect(todo).toMatch(/Not joined/);
});

test('every kit piece can stand on its own, anywhere, and have a marble dropped on it', () => {
  for (const { id } of KIT.flatMap((g) => g.kit)) {
    const d = fresh();
    d.put(id, { at: [0, -200, 90], yaw: 45 });
    const { track, problem } = d.lay(data);
    expect(problem, id).toBeNull();
    const at = track!.pieces[d.selected]!;
    expect(at.pos[0], id).toBeCloseTo(0);
    expect(at.pos[1], id).toBeCloseTo(-200);
    const trial = d.trial(data);
    expect(trial.track.pieces[trial.from]!.type, id).toBe(d.piece.type);
  }
});

test('a piece carried to an open end joins it, from either side', () => {
  const d = fresh();
  d.put('ramp', { at: [0, 0, 100], yaw: 90 });
  d.dock(d.runOf(d.selected), end(d, 'exit', 0));
  expect(d.ends().filter((e) => e.kind === 'entry')).toHaveLength(1);
  d.put('medium', { at: [0, -150, 100], yaw: 200 });
  const finish = d.all.findIndex((p) => p.type === 'finish_line');
  const before = d.lay(data).track!.pieces[finish]!.pos;
  d.dock(d.runOf(d.selected), end(d, 'entry', d.runOf(finish)));
  const { track } = d.lay(data);
  expect(track!.pieces.at(-1)!.type).toBe('finish_line');
  track!.pieces.at(-1)!.pos.forEach((v, k) => expect(v).toBeCloseTo(before[k]!, 1));
});

test('join the gap makes a track that can be raced to the end', () => {
  const d = fresh();
  const gap = d.bridge(data);
  if (typeof gap === 'string') throw new Error(gap);
  d.fill(gap);
  const { text, course, problem, todo } = d.lay(data);
  expect(problem).toBeNull();
  expect(todo).toBeNull();
  const race = new Race(RAPIER, data, course!, { seed: 3, record: false, racers: [0, 3].map((i) => ({ name: 'x', marble: data.marbles[i]!.id })) });
  while (!race.done) race.step();
  expect(race.results().every((r) => r.seconds !== null)).toBe(true);
  // Anyone can open the file, and the race loader needs no change to play it.
  expect(loadTrack(text, data).endS).toBeCloseTo(course!.endS);
});

test('most gaps can be joined, and a gap that goes uphill says so', () => {
  let joined = 0, tried = 0;
  for (const yaw of [0, 60, 120, 180, 240, 300]) {
    for (const [x, y] of [[0, 90], [80, 0], [0, -120]] as const) {
      const d = fresh();
      d.put('medium', { at: [x, y, 45], yaw });
      d.select(0);
      if (d.lay(data).problem) continue;
      tried++;
      const gap = d.bridge(data);
      if (typeof gap === 'string') continue;
      d.fill(gap);
      expect(d.lay(data).problem, `${yaw} ${x},${y}`).toBeNull();
      joined++;
    }
  }
  expect(tried).toBeGreaterThan(10);
  expect(joined / tried).toBeGreaterThan(0.85);
  const up = new FreeDraft('t', 'Up');
  up.select(1);
  up.raise(150);
  expect(up.bridge(data)).toMatch(/too high/);
});

test('taking a piece away leaves the rest where it was, and undo brings it back', () => {
  const d = fresh();
  for (const k of ['ramp', 'curve_90', 'medium', 'long']) d.add(k);
  const was = places(d.lay(data).track!);
  d.select(2);
  d.remove();
  const now = places(d.lay(data).track!);
  expect(now).toEqual(was.filter((_, i) => i !== 2));
  expect(d.ends()).toHaveLength(4);
  d.undo();
  expect(places(d.lay(data).track!)).toEqual(was);
});

test('cutting a run moves nothing, and keeps the same piece in hand', () => {
  const d = fresh();
  for (const k of ['ramp', 'curve_90', 'medium']) d.add(k);
  d.select(2);
  const was = d.lay(data).track!;
  d.cutHere();
  expect(d.piece.type).toBe(was.pieces[2]!.type);
  const now = d.lay(data).track!;
  expect(places(now)).toEqual(places(was));
  expect(d.runOf(d.selected)).toBe(1);
});

test('track that runs into loose track is named, and nothing goes through the table', () => {
  const d = fresh();
  d.put('long', { at: [-70, 0, 66], yaw: 90 });
  expect(d.lay(data).problem?.say).toMatch(/runs into piece \d+/);
  d.raise(-500);
  const { track } = d.lay(data);
  const low = Math.min(...track!.sections.flatMap((s) => (s.kind === 'sweep' ? s.rings.map((r) => r.c[1]) : [])));
  expect(low).toBeGreaterThan(0);
  expect(low).toBeLessThan(cm(8));
});

test('the gate and finish line stay, and there is a most you can build', () => {
  const d = fresh();
  d.select(0);
  d.remove();
  d.select(1);
  d.remove();
  expect(d.all).toHaveLength(2);
  for (let i = 0; i < 120; i++) d.put('short', { at: [i * 5, 0, 20], yaw: 0 });
  expect(d.all.length).toBe(LIMITS.pieces);
});

test('a half-finished build is saved and opened as it was', () => {
  const d = fresh();
  d.add('ramp');
  d.put('funnel', { at: [40, 90, 60], yaw: 30 });
  d.add('pegs');
  const { text, track } = d.lay(data);
  const again = openMaking('t', text, data);
  expect(again.kind).toBe('free');
  expect(places(again.lay(data).track!)).toEqual(places(track!));
  expect(again.lay(data).text).toBe(text);
});

test('snap tracks still open for snapping, and every level can be opened for free building', () => {
  expect(openMaking('t', new Draft('t', 'Snap').lay(data).text, data).kind).toBe('snap');
  for (const id of trackIds()) {
    const was = loadTrack(loadTrackText(id), data);
    const now = FreeDraft.open('x', loadTrackText(id), data).lay(data);
    // The house is bigger than a player's own track may be.
    if (id === 'house-run') expect(now.problem?.say).toMatch(/too tall|too long/i);
    else expect(now.problem, id).toBeNull();
    expect(now.course!.endS, id).toBeCloseTo(was.endS, 1);
  }
});

test('files from strangers are checked, loose pieces included', () => {
  const good = JSON.parse(fresh().lay(data).text) as { pieces: unknown[]; loose: Record<string, unknown>[][] };
  const tries: [string, unknown][] = [
    ['not a list', { ...good, loose: 5 }],
    ['a run that is not a list', { ...good, loose: [3] }],
    ['an empty run', { ...good, loose: [[], ...good.loose] }],
    ['no finish line', { ...good, loose: [] }],
    ['two gates', { ...good, loose: [good.pieces, ...good.loose] }],
    ['an unknown piece', { ...good, loose: [[{ ...good.loose[0]![0], type: '__proto__' }], ...good.loose] }],
    ['a place that is no number', { ...good, loose: [[{ ...good.loose[0]![0], pos: [0, 'x', 0] }]] }],
    ['a place far away', { ...good, loose: [[{ ...good.loose[0]![0], pos: [1e9, 0, 0] }]] }],
    ['a null', { ...good, loose: [[null]] }],
    ['thousands of pieces', { ...good, loose: Array.from({ length: 5000 }, () => good.loose[0]) }],
  ];
  for (const [what, file] of tries) expect(() => FreeDraft.open('x', JSON.stringify(file), data), what).toThrow(/./);
});
