import { expect, test } from 'vitest';
import { loadTrack } from '../src/sim/track.ts';
import { Turtle } from '../src/sim/turtle.ts';
import { data, testTrack } from './fixtures.ts';

function raw() {
  const t = new Turtle([0, 0, 50], 0);
  t.add('start_gate', {});
  t.add('straight', { length: 20 });
  t.add('finish_line', {});
  return t.toTrack('Tiny');
}
const load = (edit: (t: ReturnType<typeof raw>) => void) => {
  const t = raw();
  edit(t);
  return () => loadTrack(JSON.stringify(t), data);
};

test('a valid track loads', () => expect(load(() => {})).not.toThrow());
test('an unknown piece is refused by name', () =>
  expect(load((t) => (t.pieces[1]!.type = 'warp_tunnel'))).toThrow(/warp_tunnel/));
test('a newer file format is refused', () => expect(load((t) => (t.format = 2))).toThrow(/update/i));
test('two start gates are refused', () =>
  expect(load((t) => (t.pieces[1]!.type = 'start_gate'))).toThrow(/start gate/));
test('a missing finish is refused', () => expect(load((t) => t.pieces.pop())).toThrow(/finish/));
test('far away pieces are refused', () => expect(load((t) => (t.pieces[1]!.pos[0] = 99999))).toThrow(/too far/));
test('bad numbers are refused', () =>
  expect(load((t) => (t.pieces[1]!.settings = { length: 1e9 }))).toThrow(/length/));
test('an unknown material is refused', () =>
  expect(load((t) => (t.pieces[1]!.material = 'jelly'))).toThrow(/jelly/));
test('oversized files are refused', () => expect(() => loadTrack(' '.repeat(1_100_000), data)).toThrow(/1 MB/));
test('a file that would build too much is refused before anything is built', () => {
  const many = (type: string, settings: Record<string, number>, count: number) => load((t) => {
    t.pieces.splice(1, 0, ...Array.from({ length: count }, () => ({ ...t.pieces[1]!, type, settings })));
  });
  expect(many('straight', { length: 3000 }, 4)).toThrow(/meters long/);
  expect(many('peg_field', { rows: 30, width: 40, pegGap: 2.6 }, 10)).toThrow(/pegs/);
  expect(many('spinner', {}, 30)).toThrow(/spinners/);
});
test.each(['', 'hello', '7', 'null', '[]', '{"format":1,"pieces":[null,1]}'])('junk is refused politely: %s', (text) =>
  expect(() => loadTrack(text, data)).toThrow(/not a track file|needs/));
test('a color that is not a color is refused', () =>
  expect(load((t) => (t.pieces[1]!.color = 'url(x)'))).toThrow(/color/));
test('pieces that do not meet are refused', () => expect(load((t) => (t.pieces[1]!.pos[2] += 1))).toThrow(/join/));

test('the 10x scale is applied once, on load', () => {
  const track = testTrack();
  // The start gate sits at 60 cm, which is 6 m in the 10x world.
  expect(track.sections[0]!.kind).toBe('sweep');
  const first = track.sections[0]!;
  if (first.kind === 'sweep') expect(first.rings[0]!.c[1]).toBeCloseTo(6, 6);
});

test('progress only goes up along the track, and joints are smooth', () => {
  for (const sec of testTrack().sections) {
    if (sec.kind !== 'sweep') continue;
    for (let i = 1; i < sec.rings.length; i++) {
      const a = sec.rings[i - 1]!;
      const b = sec.rings[i]!;
      expect(b.s).toBeGreaterThan(a.s);
      const dot = a.t[0] * b.t[0] + a.t[1] * b.t[1] + a.t[2] * b.t[2];
      expect(dot).toBeGreaterThan(0.995); // under about 6 degrees of bend per step
    }
  }
});
