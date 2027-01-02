import { expect, test } from 'vitest';
import { findClash } from '../src/sim/clearance.ts';
import type { V3 } from '../src/sim/dmath.ts';
import { bowlPoint, place } from '../src/sim/mesh.ts';
import { bowlDrop, cm, ringAt } from '../src/sim/pieces.ts';
import { loadTrack } from '../src/sim/track.ts';
import { groundUnder, sceneryOf, type Solid } from '../src/view/scenery.ts';
import { Sight } from '../src/view/sight.ts';
import { placeTrackside } from '../src/view/trackside.ts';
import { loadTrackText, trackIds } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const track = loadTrack(loadTrackText('house-run'), data);
const scenery = sceneryOf(track)!;
const SKIN = cm(0.5);
/** A marble on the floor, and a little air over it. */
const ROOM = cm(3);

function inside(s: Solid, [x, y, z]: V3): boolean {
  if (x <= s.lo[0] || x >= s.hi[0] || y <= s.lo[1] || y >= s.hi[1] || z <= s.lo[2] || z >= s.hi[2]) return false;
  const r = (s.hi[0] - s.lo[0]) / 2;
  return !s.round || Math.hypot(x - s.lo[0] - r, z - s.lo[2] - r) < r;
}

/** Points about 1 cm apart through the whole track: its wood, and the air a marble rolls through. */
function* through(): Generator<{ p: V3; where: string }> {
  for (const sec of track.sections) {
    if (sec.kind === 'funnel') {
      const where = `piece ${sec.piece}, the bowl`;
      for (let a = 0; a < 48; a++) {
        for (let r = sec.hole; r <= sec.rim + SKIN; r += cm(1)) {
          for (let y = -bowlDrop(sec, r) - SKIN; y < sec.wall + cm(1); y += cm(1)) yield { p: bowlPoint(sec, r, (a * Math.PI) / 24, y), where };
        }
      }
      continue;
    }
    const last = sec.rings[sec.rings.length - 1]!.s;
    for (let s = sec.rings[0]!.s; s <= last; s += cm(1)) {
      const r = ringAt(sec.rings, s);
      const wide = r.half + SKIN;
      const steps = Math.ceil((wide * 2) / cm(1));
      for (let k = 0; k <= steps; k++) {
        for (let y = -SKIN; y <= Math.max(r.wall, ROOM); y += cm(0.5)) yield { p: place(r, -wide + (2 * wide * k) / steps, y), where: `piece ${r.piece}` };
      }
    }
  }
}

test('no furniture cuts through the track', () => {
  const hits = new Set<string>();
  for (const { p, where } of through()) {
    for (const s of scenery.solids) if (inside(s, p)) hits.add(`${where} in ${s.name} ${s.lo.map((v) => Math.round(v * 10)).join()}`);
  }
  expect([...hits]).toEqual([]);
});

test('the track never runs into itself', () => expect(findClash(track)).toBeNull());

test('only the house has furniture, and only around its own track', () => {
  for (const id of trackIds()) expect(sceneryOf(loadTrack(loadTrackText(id), data)) === null, id).toBe(id !== 'house-run');
  const moved = JSON.parse(loadTrackText('house-run'));
  for (const p of moved.pieces) p.pos[0] += 10;
  expect(sceneryOf(loadTrack(JSON.stringify(moved), data))).toBeNull();
});

test('posts stand on what is under them, and go down to the floor where nothing is', () => {
  const landing = track.sections[0]!;
  const c = landing.kind === 'sweep' ? landing.rings[0]!.c : [0, 0, 0] as V3;
  expect(groundUnder(scenery.solids, c)).toBeGreaterThan(cm(272));
  expect(groundUnder(scenery.solids, c)).toBeLessThan(c[1]);
  expect(groundUnder(scenery.solids, [cm(100), cm(50), cm(200)])).toBeCloseTo(0, 1);
  expect(groundUnder([], c)).toBe(0);
});

test('cameras see furniture as solid', () => {
  const fridge = scenery.solids.find((s) => s.name === 'fridge')!;
  const mid = fridge.lo.map((v, k) => (v + fridge.hi[k]!) / 2) as V3;
  const [left, right]: [V3, V3] = [[fridge.lo[0] - 1, mid[1], mid[2]], [fridge.hi[0] + 1, mid[1], mid[2]]];
  const [without, withIt] = [new Sight(track), new Sight(track, scenery.solids)];
  expect(without.clear(left, right)).toBe(true);
  expect(withIt.clear(left, right)).toBe(false);
  expect(without.room(mid)).toBe(true);
  expect(withIt.room(mid)).toBe(false);
  expect(withIt.room([fridge.lo[0] - 0.1, mid[1], mid[2]])).toBe(false);
  for (const spot of placeTrackside(track, withIt)) expect(withIt.room(spot.pos)).toBe(true);
});

test('a marble behind the sofa is hidden, and a round thing hides only what is behind it', () => {
  const sofa: Solid = { name: 'sofa', color: '#000000', lo: [500, 0, 500], hi: [504, 4, 502], round: false };
  const pole: Solid = { ...sofa, lo: [500, 0, 500], hi: [504, 4, 504], round: true };
  expect(new Sight(track, [sofa]).clear([502, 2, 498], [502, 2, 505])).toBe(false);
  expect(new Sight(track, [sofa]).clear([502, 5, 498], [502, 5, 505])).toBe(true);
  expect(new Sight(track, [pole]).clear([502, 2, 498], [502, 2, 506])).toBe(false);
  // Past the corner of its box, where there is no pole.
  expect(new Sight(track, [pole]).clear([503.9, 2, 498], [505.9, 2, 501])).toBe(true);
});

test('everyone gets home with time to spare', () => {
  for (const seed of [1, 2]) {
    const race = newRace(track, seed);
    race.runToEnd();
    expect(race.results().filter((r) => r.status === 'finished').length).toBeGreaterThanOrEqual(7);
    expect(race.time).toBeLessThan(data.rules.maxRaceSeconds * 0.9);
    race.dispose();
  }
});
