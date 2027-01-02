import { expect, test } from 'vitest';
import { kick, pegTouched } from '../src/sim/obstacles.ts';
import type { Peg } from '../src/sim/pieces.ts';
import { marbleBody, spawnMarble } from '../src/sim/marble.ts';
import { Turtle } from '../src/sim/turtle.ts';
import { loadTrack } from '../src/sim/track.ts';
import { buildWorld } from '../src/sim/world.ts';
import { data, newRace, RAPIER, slopeTrack } from './fixtures.ts';

/** Speed down the course after touching a powered peg from behind and to one side. */
function speedAfterKick(heft: number, bounce: number): number {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const build = marbleBody({ heft, roll: 3, grip: 3, bounce }, data);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.1, 0.12));
  world.createCollider(RAPIER.ColliderDesc.ball(build.radius).setMass(build.mass), body);
  const peg: Peg = { base: [0, 0, 0], up: [0, 1, 0], powered: true, piece: 0 };
  const hit = pegTouched(body, build, [peg], data);
  expect(hit?.peg).toBe(peg);
  kick(body, build, hit!.away, [1, 0, 0], data);
  world.step();
  const { x } = body.linvel();
  world.free();
  return x;
}

test('a powered peg sends marbles down the course, light and bouncy ones most', () => {
  expect(speedAfterKick(3, 3)).toBeGreaterThan(0.2);
  // The kick is a fixed push, so speed goes exactly as bounciness over weight, whatever the numbers in /data.
  const { massGrams: m, restitution: r } = data.stats.levels;
  expect(speedAfterKick(1, 3) / speedAfterKick(5, 3)).toBeCloseTo(m[4]! / m[0]!, 3);
  expect(speedAfterKick(3, 5) / speedAfterKick(3, 1)).toBeCloseTo(r[4]! / r[0]!, 3);
  expect(m[4]!).toBeGreaterThan(m[0]!);
  expect(r[4]!).toBeGreaterThan(r[0]!);
});

/** Speed a marble keeps, straight back, after meeting one peg head-on. */
function reboundSpeed(powered: boolean, bounce: number): number {
  const track = slopeTrack(0);
  track.pegs = [{ base: [2, track.gates[0]![1] - 0.1, 0], up: [0, 1, 0], powered, piece: 0 }];
  const world = buildWorld(RAPIER, data, track);
  world.gravity = { x: 0, y: 0, z: 0 };
  const body = spawnMarble(RAPIER, world, marbleBody({ heft: 3, roll: 3, grip: 3, bounce }, data), [1.8, track.gates[0]![1] + 0.1, 0]);
  body.setLinvel({ x: 5, y: 0, z: 0 }, true);
  for (let k = 0; k < 24; k++) world.step();
  const { x } = body.linvel();
  world.free();
  return -x;
}

test('a powered peg is springy for every marble, and a plain one only for bouncy marbles', () => {
  expect(reboundSpeed(false, 5)).toBeGreaterThan(reboundSpeed(false, 1) * 1.3);
  expect(reboundSpeed(true, 1)).toBeCloseTo(reboundSpeed(true, 5), 1);
  expect(reboundSpeed(true, 1)).toBeGreaterThan(reboundSpeed(false, 1) * 1.3);
});

test('no marble is ever held up by a peg', () => {
  // Spencer saw Steady stuck on the pegs. A marble that met one nose-on could balance there for seconds.
  const t = new Turtle([0, 0, 60], 0);
  t.add('start_gate', { slopeIn: 7, slopeOut: 6.5 });
  t.add('peg_field', { length: 139, rows: 26, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, slopeIn: 6.5, slopeOut: 6.5, widthIn: 18 });
  t.add('finish_line', { slopeIn: 6.5, slopeOut: 1 });
  const track = loadTrack(JSON.stringify(t.toTrack('Peg rig')), data);
  let longest = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const race = newRace(track, seed);
    const still = data.marbles.map(() => 0);
    while (!race.done) {
      race.step();
      still.forEach((_, i) => {
        const held = race.statusOf(i) === 'racing' && race.time > 0.6 && race.speedOf(i) < 0.6;
        still[i] = held ? still[i]! + 1 / 240 : 0;
        longest = Math.max(longest, still[i]!);
      });
    }
    expect(race.events.filter((e) => e.type === 'stuck')).toEqual([]);
    race.dispose();
  }
  expect(longest).toBeLessThan(0.75);
});
