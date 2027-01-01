import { expect, test } from 'vitest';
import { newCursor, locate } from '../src/sim/locate.ts';
import { profile } from '../src/sim/mesh.ts';
import { ringAt } from '../src/sim/pieces.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const track = loadTrack(loadTrackText('kitchen-table'), data);
const R = 0.08;

/** Shortest distance from a point to the channel's cross-section. */
function toWall(px: number, py: number, pts: [number, number][]): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const u = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    best = Math.min(best, Math.hypot(px - ax - u * (bx - ax), py - ay - u * (by - ay)));
  }
  return best;
}

test('marbles never clip into the track or each other, and never jump', () => {
  const worst = { trackSink: 0, marbleOverlap: 0, jump: 0, topSpeed: 0 };
  let deepSteps = 0;
  let steps = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const race = newRace(track, seed);
    const cursors = Array.from({ length: 8 }, newCursor);
    let before = race.positions();
    while (!race.done) {
      const resets = race.events.filter((e) => e.type === 'reset').length;
      race.step();
      const now = race.positions();
      const moved = race.events.filter((e) => e.type === 'reset').length === resets;
      now.forEach((p, i) => {
        steps++;
        const c = cursors[i]!;
        locate(track, c, ...p, R);
        const sec = track.sections[c.section]!;
        if (sec.kind === 'sweep' && c.ring > 0) {
          const sink = R - toWall(c.lateral, c.height, profile(ringAt(sec.rings, c.s)));
          worst.trackSink = Math.max(worst.trackSink, sink / R);
          if (sink / R > 0.15) deepSteps++;
        }
        const jump = Math.hypot(...p.map((v, k) => v - before[i]![k]!));
        if (moved) worst.jump = Math.max(worst.jump, jump);
        worst.topSpeed = Math.max(worst.topSpeed, race.speedOf(i));
        for (let j = 0; j < i; j++) {
          const d = Math.hypot(...p.map((v, k) => v - now[j]![k]!));
          worst.marbleOverlap = Math.max(worst.marbleOverlap, (2 * R - d) / R);
        }
      });
      before = now;
    }
    race.dispose();
  }
  console.log({ ...worst, shareOfStepsSunkOver15Percent: deepSteps / steps });
  expect(worst.marbleOverlap).toBeLessThan(0.25);
  expect(worst.trackSink).toBeLessThan(0.3);
  expect(deepSteps / steps).toBeLessThan(0.001);
  expect(worst.jump).toBeLessThan(R); // never more than half its own width in one step
});
