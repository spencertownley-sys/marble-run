import { expect, test } from 'vitest';
import { findClash } from '../src/sim/clearance.ts';
import { loadTrack } from '../src/sim/track.ts';
import { Turtle } from '../src/sim/turtle.ts';
import { data } from './fixtures.ts';

/** Once round a circle and across its own start, dropping at this slope. */
function loop(slope: number) {
  const t = new Turtle([0, 0, 200], 0);
  const s = { slopeIn: slope, slopeOut: slope };
  t.add('start_gate', s).add('straight', { ...s, length: 60, widthIn: 18 });
  for (let k = 0; k < 4; k++) t.add('banked_curve', { ...s, radius: 20 });
  return loadTrack(JSON.stringify(t.add('straight', { ...s, length: 30 }).add('finish_line', s).toTrack('Loop')), data);
}

test('a track that runs into itself says which pieces touch', () => {
  const clash = findClash(loop(1));
  expect(clash).not.toBeNull();
  expect(clash!.a).toBeLessThan(clash!.b);
});

test('a track may cross over itself with room to spare', () => expect(findClash(loop(8))).toBeNull());

test('track may run under a funnel but not through it', () => {
  const t = new Turtle([0, 0, 200], 0);
  t.add('start_gate', {}).add('ramp', { length: 60, widthIn: 18, taperIn: 30 }).add('swirl_funnel', {});
  t.add('straight', { length: 30, slopeIn: 5, slopeOut: 5 }).add('finish_line', { slopeIn: 5, slopeOut: 1 });
  const track = loadTrack(JSON.stringify(t.toTrack('Under')), data);
  expect(findClash(track)).toBeNull();
  // Lift everything after the bowl to the height of its rim.
  const bowl = track.sections.find((s) => s.kind === 'funnel')!;
  const out = track.sections.at(-1)!;
  if (bowl.kind !== 'funnel' || out.kind !== 'sweep') throw new Error('unexpected track');
  for (const r of out.rings) r.c = [r.c[0], bowl.center[1], r.c[2]];
  expect(findClash(track)?.a).toBe(bowl.piece);
});
