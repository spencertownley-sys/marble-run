import { expect, test } from 'vitest';
import { kickFromPegs } from '../src/sim/obstacles.ts';
import type { Peg } from '../src/sim/pieces.ts';
import { marbleBody } from '../src/sim/marble.ts';
import { data, RAPIER } from './fixtures.ts';

/** Speed down the course after touching a powered peg from behind and to one side. */
function speedAfterKick(heft: number, bounce: number): number {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const build = marbleBody({ heft, roll: 3, grip: 3, bounce }, data);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.1, 0.12));
  world.createCollider(RAPIER.ColliderDesc.ball(build.radius).setMass(build.mass), body);
  const peg: Peg = { base: [0, 0, 0], up: [0, 1, 0], powered: true, piece: 0 };
  expect(kickFromPegs(body, build, [peg], [1, 0, 0], data)).toBe(true);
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
