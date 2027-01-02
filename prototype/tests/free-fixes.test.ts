import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { FreeDraft } from '../src/app/free.ts';
import { levelOf } from '../src/app/levels.ts';
import { openMaking } from '../src/app/open.ts';
import { KIT, PUT_AT } from '../src/app/parts.ts';
import { settingsOf } from '../src/sim/pieces.ts';
import { Tester } from '../src/app/tester.ts';
import { Race } from '../src/sim/race.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { data, RAPIER } from './fixtures.ts';

const fresh = (): FreeDraft => new FreeDraft('t', 'Test');

test('whatever the builder allows, loose or not, can be opened again', () => {
  for (const kit of ['spinner', 'funnel', 'pegs_long', 'tower']) {
    const d = fresh();
    let refused: string | null = null;
    for (let i = 0; i < 70 && !refused; i++) refused = d.attempt((x) => x.put(kit, { at: [(i % 8) * 130, 300 + Math.floor(i / 8) * 130, 100], yaw: 0 }), data).refused;
    expect(refused, kit).toMatch(/too|most/i);
    expect(() => openMaking('t', d.lay(data).text, data), kit).not.toThrow();
  }
});

test('a saved track of your own that no longer opens is still listed', () => {
  expect(levelOf('x', '{"format":1}', true, data)).toMatchObject({ broken: true });
  expect(levelOf('x', '{"format":1}', false, data)).toBeNull();
});

test('a marble dropped on any loose piece reaches its end', () => {
  for (const { id } of KIT.flatMap((g) => g.kit)) {
    const d = fresh();
    d.put(id, { at: [0, -200, 120], yaw: 0 });
    d.lay(data);
    const { track, from, until } = d.trial(data);
    const shown = settingsOf(d.lay(data).track!.pieces[d.selected]!);
    expect(settingsOf(track.pieces[from]!).widthIn, id).toBe(shown.widthIn);
    const marble = data.marbles[0]!;
    const race = new Race(RAPIER, data, track, { seed: 1, record: false, from, racers: [{ name: marble.name, marble: marble.id }] });
    while (!race.done && race.progressOf(0) < until && race.time < 25) race.step();
    expect(race.progressOf(0), id).toBeGreaterThanOrEqual(until - 1e-6);
    race.dispose();
  }
});

test('a test drop knows which piece its run begins with', () => {
  const d = fresh();
  d.put('spinner', { at: [0, -200, 120], yaw: 0 });
  d.put('spinner', { at: [0, 200, 120], yaw: 0 });
  expect(d.trial(data).first).toBe(d.selected);
  d.select(0);
  expect(d.trial(data).first).toBe(0);
});

test('breaking a track apart and joining the gap puts it back', () => {
  const text = new Draft('t', 'Snap').lay(data).text;
  const count = FreeDraft.open('t', text, data).all.length;
  for (let k = 1; k < count; k++) {
    const d = FreeDraft.open('t', text, data);
    const before = d.lay(data).course!.endS;
    d.select(k);
    d.cutHere();
    expect(d.lay(data).course).toBeNull();
    const gap = d.bridge(data);
    if (typeof gap === 'string') throw new Error(`${k}: ${gap}`);
    d.fill(gap);
    expect(d.all.length).toBe(count);
    expect(d.lay(data).course!.endS).toBeCloseTo(before, 1);
  }
});

test('filled gaps are never steep enough to throw marbles', () => {
  for (const [x, y, z, yaw] of [[90, 0, 30, 0], [60, 80, 35, 90], [0, 120, 20, 180], [120, -60, 30, 270]] as const) {
    const d = fresh();
    d.put('medium', { at: [x, y, z], yaw });
    d.select(0);
    if (d.lay(data).problem) continue;
    const gap = d.bridge(data);
    if (typeof gap === 'string') continue;
    for (const p of gap.parts.slice(1, -1)) expect(p.settings.slopeIn).toBeLessThanOrEqual(16);
  }
});

test('joining a piece to the front of a run leaves the run where it was', () => {
  const d = fresh();
  d.put('medium', { at: [0, -200, 150], yaw: 0 });
  const finish = (): number => d.all.findIndex((p) => p.type === 'finish_line');
  const was = d.lay(data).track!.pieces[finish()]!.pos;
  d.add('steep');
  const run = d.runOf(d.selected);
  d.dock(run, d.ends().find((e) => e.kind === 'entry' && e.run === d.runOf(finish()))!);
  d.lay(data).track!.pieces[finish()]!.pos.forEach((v, k) => expect(v).toBeCloseTo(was[k]!, 1));
});

test('files from a newer version say so, finished or not', () => {
  const raw = JSON.parse(fresh().lay(data).text) as object;
  expect(() => FreeDraft.open('x', JSON.stringify({ ...raw, format: 99 }), data)).toThrow(/newer version/);
});

test('removing a lone piece does not pick the start gate', () => {
  const d = fresh();
  d.put('medium', { at: [0, -200, 90], yaw: 0 });
  d.put('long', { at: [0, 200, 90], yaw: 0 });
  d.remove();
  expect(d.piece.type).not.toBe('start_gate');
});

test('a track too long for free building is refused with a reason', () => {
  const raw = JSON.parse(loadTrackText('kitchen-table')) as { pieces: object[] };
  expect(() => FreeDraft.open('x', JSON.stringify({ ...raw, pieces: Array.from({ length: 200 }, () => raw.pieces[1]) }), data)).toThrow(/too many pieces/);
});

test('one piece put down anywhere, then Join the gap twice, makes a track marbles finish', () => {
  for (const [i, kit] of ['medium', 'long', 'curve_90', 'funnel', 'pegs', 'curve_banked_180'].entries()) {
    const d = fresh();
    d.put(kit, { at: [-20 + i * 12, i % 2 ? 40 : -55, PUT_AT], yaw: 0 });
    for (let k = 0; k < 2; k++) {
      const gap = d.bridge(data);
      if (typeof gap === 'string') throw new Error(`${kit}: ${gap}`);
      d.fill(gap);
    }
    const t = new Tester(RAPIER, data, 220);
    t.start(d.lay(data).course!);
    while (t.report.busy) t.work(50, () => performance.now());
    expect(t.report.problem, kit).toBeNull();
  }
});
