import { expect, test } from 'vitest';
import { loadTrackText } from '../tools/node-data.ts';
import { loadTrack } from '../src/sim/track.ts';
import { runRaces, summarize } from '../tools/batch.ts';
import { data, newRace } from './fixtures.ts';

const track = loadTrack(loadTrackText('kitchen-table'), data);

test('the track has everything Step 0.3 asks for', () => {
  const types = new Set(track.pieces.map((p) => p.type));
  for (const t of ['start_gate', 'ramp', 'banked_curve', 'swirl_funnel', 'peg_field', 'spinner', 'straight', 'finish_line']) {
    expect(types.has(t), t).toBe(true);
  }
  expect(track.spinners).toHaveLength(1);
});

test('no two levels of track touch each other', () => {
  const rings = track.sections.flatMap((s) => (s.kind === 'sweep' ? s.rings : []));
  for (const a of rings) {
    for (const b of rings) {
      if (b.s - a.s < 5) continue;
      const flat = Math.hypot(a.c[0] - b.c[0], a.c[2] - b.c[2]);
      const gap = a.c[1] - b.c[1];
      // Side by side is fine. One above the other needs room for walls and a marble.
      if (flat < a.half + b.half + 0.05) expect(gap, `s ${a.s.toFixed(1)} over ${b.s.toFixed(1)}`).toBeGreaterThan(b.wall + 0.1);
    }
  }
});

test('the race seed sets the gate order and the spinner angle', () => {
  const a = newRace(track, 1, { record: true });
  const b = newRace(track, 2, { record: true });
  expect(a.gateOrder).not.toEqual(b.gateOrder);
  expect([...a.gateOrder].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  const pa: number[] = [];
  const pb: number[] = [];
  a.recording!.pose(8, 0, pa);
  b.recording!.pose(8, 0, pb);
  expect(pa.slice(0, 3)).toEqual(pb.slice(0, 3));
  expect(pa.slice(3)).not.toEqual(pb.slice(3));
});

test('200 races: 95% of marbles finish, 3 or more lead changes, about 30 seconds, nobody escapes', async () => {
  const sum = summarize(await runRaces('kitchen-table', Array.from({ length: 200 }, (_, i) => i + 1)));
  console.log(sum);
  expect(sum.races).toBe(200);
  expect(sum.finishRate).toBeGreaterThanOrEqual(data.rules.trackMinFinishRate);
  expect(sum.medianLeadChanges).toBeGreaterThanOrEqual(3);
  expect(sum.escapes).toBe(0);
  expect(sum.medianWinSeconds).toBeGreaterThan(25);
  expect(sum.medianWinSeconds).toBeLessThan(40);
});
