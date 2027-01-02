import { expect, test } from 'vitest';
import { Turtle } from '../src/sim/turtle.ts';
import type { GameData } from '../src/sim/data.ts';
import { loadTrack, type Track } from '../src/sim/track.ts';
import { data, newRace, slopeTrack } from './fixtures.ts';

/** Two marbles alike in everything but Grip. Point totals don't matter here. */
const pair: GameData = {
  ...data,
  marbles: [1, 5].map((grip) => ({ ...data.marbles[0]!, id: `grip${grip}`, stats: { heft: 3, roll: 3, grip, bounce: 3 } })),
};
function seconds(track: Track, grip: number): number {
  const times = [1, 2, 3, 4].map((seed) => {
    const race = newRace(track, seed, { data: pair, racers: [{ name: 'a', marble: `grip${grip}` }] });
    race.runToEnd();
    const t = race.results()[0]!.seconds!;
    race.dispose();
    return t;
  });
  return times.reduce((a, b) => a + b, 0) / times.length;
}

test('Grip pays in curves and not on a straight', () => {
  const t = new Turtle([0, 0, 110], 0);
  t.add('start_gate', { slopeIn: 8, slopeOut: 8 });
  t.add('ramp', { length: 45, slopeIn: 8, slopeOut: 3, widthIn: 18, taperIn: 32 });
  t.add('banked_curve', { radius: 16, angle: 900, bank: 18, slopeIn: 3, slopeOut: 3 });
  t.add('finish_line', { slopeIn: 3, slopeOut: 1 });
  const bends = loadTrack(JSON.stringify(t.toTrack('Bends')), data);
  expect(seconds(bends, 1) - seconds(bends, 5)).toBeGreaterThan(0.2);
  const straight = slopeTrack(3);
  expect(Math.abs(seconds(straight, 1) - seconds(straight, 5))).toBeLessThan(0.05);
});
