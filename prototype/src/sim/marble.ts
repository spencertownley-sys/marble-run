import type RapierModule from '@dimforge/rapier3d-deterministic-compat';
import type { RigidBody, World } from '@dimforge/rapier3d-deterministic-compat';
import type { GameData, Stats } from './data.ts';
import type { V3 } from './dmath.ts';
import { cm } from './pieces.ts';

export type Rapier = typeof RapierModule;

export interface MarbleBody {
  radius: number;
  /** Kilograms in the 10x world. Ten times longer means a thousand times heavier, so grams become kilograms. */
  mass: number;
  rollingResistance: number;
  friction: number;
  restitution: number;
  cornerLoss: number;
}

export function marbleBody(stats: Stats, data: GameData): MarbleBody {
  const { levels } = data.stats;
  return {
    radius: cm(data.physics.marbleRadiusCm),
    mass: levels.massGrams[stats.heft - 1]!,
    rollingResistance: levels.rollingResistance[stats.roll - 1]!,
    friction: levels.friction[stats.grip - 1]!,
    restitution: levels.restitution[stats.bounce - 1]!,
    cornerLoss: levels.cornerLoss[stats.grip - 1]!,
  };
}

/** Every marble spins like a solid ball (2/5 m r²), so none has a hidden handicap. */
export function spawnMarble(R: Rapier, world: World, b: MarbleBody, at: V3): RigidBody {
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic().setTranslation(...at).setCcdEnabled(true).setCanSleep(false),
  );
  world.createCollider(
    R.ColliderDesc.ball(b.radius)
      .setMass(b.mass)
      .setFriction(b.friction)
      .setFrictionCombineRule(R.CoefficientCombineRule.Multiply)
      .setRestitution(b.restitution)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    body,
  );
  return body;
}

/**
 * Air drag, rolling resistance and cornering loss for one step. All push straight back against the motion.
 * Cornering loss starts once the sideways force passes what any marble can hold, so it is nothing on a straight,
 * little at a sensible speed, and steep for a marble that enters a curve too fast.
 */
export function applyLosses(body: RigidBody, b: MarbleBody, data: GameData, onSurface: boolean, surfaceRolling: number, bend: number, cornerLoss: number): number {
  const { airDrag, gravity, rollingFadeSpeed, stepsPerSecond } = data.physics;
  const v = body.linvel();
  const speed = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (speed < 1e-6) return speed;
  let force = airDrag * speed * speed;
  if (onSurface) force += b.rollingResistance * surfaceRolling * b.mass * gravity * Math.min(1, speed / rollingFadeSpeed);
  if (onSurface) force += cornerLoss * b.mass * Math.max(0, bend * speed * speed - data.physics.cornerFree);
  const k = -force / stepsPerSecond / speed;
  body.applyImpulse({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
  return speed;
}
