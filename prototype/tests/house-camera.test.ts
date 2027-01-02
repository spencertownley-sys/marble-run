import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { ViewState } from '../src/app/contract.ts';
import type { V3 } from '../src/sim/dmath.ts';
import { loadTrack } from '../src/sim/track.ts';
import { Crew } from '../src/view/crew.ts';
import { Rigs } from '../src/view/rigs.ts';
import { sceneryOf } from '../src/view/scenery.ts';
import { Sight } from '../src/view/sight.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const track = loadTrack(loadTrackText('house-run'), data);
const { solids } = sceneryOf(track)!;
const buried = (p: THREE.Vector3): boolean => solids.some((s) => p.toArray().every((v, k) => v > s.lo[k]! && v < s.hi[k]!));

/** One race as one player sees it: how much of it their marble is in view, and how long each kind of camera is on. */
function film(seed: number, player: number): { seen: number; buried: number; share: Record<string, number> } {
  const marbles = data.marbles.map(() => ({ position: new THREE.Vector3() }));
  const crew = new Crew({ marbles }, track, seed);
  const race = newRace(track, seed);
  const share: Record<string, number> = {};
  let [told, seen, inside, frames] = [0, 0, 0, 0];
  while (race.statusOf(player) === 'racing') {
    for (let k = 0; k < 4; k++) race.step();
    race.positions().forEach((p: V3, i) => marbles[i]!.position.set(...p));
    const state: ViewState = {
      phase: 'racing', dt: 1 / 60, seconds: race.time, order: race.standings(), players: [player], events: race.events.slice(told), photo: null,
      racers: data.marbles.map((_, i) => ({
        progress: race.progressOf(i), gap: 0, speed: race.speedOf(i), heading: race.headingOf(i), inBowl: race.inBowl(i), racing: race.statusOf(i) === 'racing',
      })),
    };
    told = race.events.length;
    crew.update(state);
    frames++;
    const { lens } = crew.director.shot!;
    share[lens] = (share[lens] ?? 0) + 1;
    if (crew.scout.sees(crew.main.camera, player)) seen++;
    if ([crew.main.camera, ...crew.windows.map((w) => w.camera)].some((c) => buried(c.position))) inside++;
  }
  race.dispose();
  for (const k in share) share[k] = Math.round((100 * share[k]!) / frames);
  return { seen: seen / frames, buried: inside / frames, share };
}

test('a race through the house stays on camera, and no camera goes through the furniture', () => {
  for (const [seed, player] of [[5, 3], [8, 0]] as const) {
    const f = film(seed, player);
    expect(f.seen).toBeGreaterThan(0.9);
    expect(f.buried).toBe(0);
  }
});

test('before the drop, the camera flies in from a view of the whole house to the faces at the gate', () => {
  const marbles = track.gates.map((g) => ({ position: new THREE.Vector3(...g) }));
  const rigs = new Rigs({ marbles }, track, new Sight(track, solids), []);
  const lens = new THREE.PerspectiveCamera(40, 16 / 9, 0.04, 140);
  const shown = (p: V3): boolean => {
    const q = new THREE.Vector3(...p).project(lens);
    return Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
  };
  const aim = (close: number): void => {
    const pose = rigs.lineUp(close);
    lens.position.copy(pose.at);
    lens.lookAt(pose.look);
    lens.updateMatrixWorld();
  };
  aim(0);
  for (const sec of track.sections) if (sec.kind === 'sweep') for (const r of sec.rings) expect(shown(r.c)).toBe(true);
  for (let close = 0; close <= 1; close += 0.01) {
    aim(close);
    expect(buried(lens.position)).toBe(false);
  }
  aim(1);
  expect(lens.position.distanceTo(marbles[3]!.position)).toBeLessThan(3);
  for (const g of track.gates) expect(shown(g)).toBe(true);
});
