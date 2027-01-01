import { expect, test } from 'vitest';
import type { Plan } from '../src/sim/bots.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { compare, setUp, sweep, toOutcome } from '../tools/timing.ts';
import { data } from './fixtures.ts';

const track = loadTrack(loadTrackText('kitchen-table'), data);
const whole = (seed: number, plan: Plan) => {
  const s = setUp(data, track, seed, plan);
  const out = toOutcome(s, true);
  s.race.dispose();
  return out;
};

test('split races give exactly the results of races run from the start', () => {
  const plans: Plan[] = [{ habit: 'random' }, { habit: 'reading' }, { habit: 'clock', times: [6, 19] }];
  for (const seed of [3, 12]) {
    expect(compare(data, track, seed, plans, true)).toEqual(plans.map((p) => whole(seed, p)));
  }
}, 60_000);

test('a sweep gives exactly the results of pressing at each second from the start', () => {
  const rows = sweep(data, track, 21, 0, 31, true);
  expect(rows).toHaveLength(32);
  for (const t of [0, 4, 11, 20, 28]) expect(rows[t]).toEqual(whole(21, { habit: 'clock', times: [t, undefined] }));
}, 60_000);
