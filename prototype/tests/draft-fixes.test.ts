import { expect, test } from 'vitest';
import { Draft } from '../src/app/draft.ts';
import { LIMITS } from '../src/app/parts.ts';
import { settingsOf, type Settings } from '../src/sim/pieces.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadTrackText, trackIds } from '../tools/node-data.ts';
import { data } from './fixtures.ts';

const fresh = (): Draft => new Draft('t', 'Test');
const setOf = (d: Draft, i = d.selected): Settings => settingsOf({ ...d.parts[i]!, uid: 1, pos: [0, 0, 0], rot: [0, 0, 0] });

test('a change no track file could hold is taken back, with a reason, and nothing is lost', () => {
  const d = fresh();
  let refused: string | null = null;
  let good = d.lay(data).text;
  for (let i = 0; i < 70 && !refused; i++) {
    const was = JSON.stringify(d.parts);
    const tried = d.attempt((x) => x.add('long'), data);
    refused = tried.refused;
    if (refused) expect(JSON.stringify(d.parts)).toBe(was);
    else good = tried.laid!.text;
  }
  expect(refused).toMatch(/too far/);
  expect(d.lay(data).text).toBe(good);
  expect(d.parts.length).toBeLessThan(LIMITS.pieces);
  expect(d.canRedo).toBe(false);
});

test('steeper never makes a piece gentler, and shorter never makes one longer', () => {
  for (const id of trackIds()) {
    const d = Draft.open('x', loadTrackText(id), data);
    for (let i = 0; i < d.parts.length - 1; i++) {
      for (const way of [1, -1] as const) {
        d.select(i);
        const before = setOf(d);
        d.tilt(way);
        const tilted = setOf(d);
        for (const k of ['slopeIn', 'slopeOut']) if (before[k] !== undefined) expect((tilted[k]! - before[k]!) * way, `${id} piece ${i + 1} ${k}`).toBeGreaterThanOrEqual(0);
        d.undo();
        d.select(i);
        const size = setOf(d);
        d.stretch(way);
        const sized = setOf(d);
        for (const k of ['length', 'radius', 'rim', 'rows']) if (size[k] !== undefined) expect((sized[k]! - size[k]!) * way, `${id} piece ${i + 1} ${k}`).toBeGreaterThanOrEqual(0);
        d.undo();
      }
    }
  }
});

test('a piece beyond the usual range comes back one step at a time', () => {
  const d = fresh();
  d.add('steep');
  d.parts[d.selected]!.settings.slopeOut = 34;
  d.tilt(1);
  expect(setOf(d).slopeOut).toBe(34);
  d.tilt(-1);
  expect(setOf(d).slopeOut).toBe(33);
});

test('after saving and opening, the same buttons still do the same', () => {
  for (const kit of ['medium', 'curve_banked_90', 'pegs', 'spiral', 'gravel', 'spinner', 'funnel']) {
    const d = fresh();
    d.add(kit);
    const again = Draft.open('t', d.lay(data).text, data);
    const at = d.selected;
    for (const x of [d, again]) {
      x.select(at);
      for (let i = 0; i < 4; i++) x.tilt(1);
      x.select(at - 1);
      for (let i = 0; i < 2; i++) x.tilt(1);
    }
    expect(again.lay(data).text, kit).toBe(d.lay(data).text);
  }
});

test('the measured time stays with a track until its pieces change', () => {
  const d = fresh();
  d.measured(21.34, 6);
  const text = d.lay(data).text;
  expect(JSON.parse(text).test).toEqual({ typicalSeconds: 21.3, leadChanges: 6 });
  const again = Draft.open('t', text, data);
  again.rename('New name');
  expect(JSON.parse(again.lay(data).text).test).toEqual({ typicalSeconds: 21.3, leadChanges: 6 });
  again.add('short');
  expect(JSON.parse(again.lay(data).text).test).toBeUndefined();
  again.undo();
  expect(JSON.parse(again.lay(data).text).test).toBeDefined();
});

test('a copied level keeps its place', () => {
  const garden = trackIds().find((id) => loadTrack(loadTrackText(id), data).place === 'garden')!;
  expect(Draft.open('x', loadTrackText(garden), data).lay(data).track!.place).toBe('garden');
});

test('when the finish line is what clashes, the advice is something a player can do', () => {
  const d = fresh();
  d.add('spiral');
  d.tilt(-1);
  const { problem } = d.lay(data);
  expect(problem?.say).toMatch(/^The finish line runs into piece 5\. Make piece 5 steeper or wider, or add another piece\.$/);
});

test('odd files are refused in plain words, and extra settings are left behind', () => {
  const good = JSON.parse(fresh().lay(data).text);
  const withFirst = (change: object): string => JSON.stringify({ ...good, pieces: good.pieces.map((p: object, i: number) => (i === 1 ? { ...p, ...change } : p)) });
  const why = (text: string): string => {
    try {
      loadTrack(text, data);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  };
  for (const bad of [{ uid: 'x'.repeat(4000) }, { uid: undefined }, { type: ['straight'] }, { type: 'x'.repeat(4000) }, { material: ['wood'] }, { settings: 7 }]) {
    const said = why(withFirst(bad));
    expect(said, JSON.stringify(bad).slice(0, 40)).not.toBe('');
    expect(said.length).toBeLessThan(120);
    expect(said).not.toMatch(/is not a function|undefined/);
  }
  const padded = Draft.open('t', withFirst({ settings: { ...good.pieces[1].settings, junk: 'x'.repeat(5000) } }), data);
  expect(padded.lay(data).text).not.toContain('junk');
});
