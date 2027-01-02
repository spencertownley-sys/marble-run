/** Moving and powered parts of the track. */
import type { RigidBody, World } from '@dimforge/rapier3d-deterministic-compat';
import type { GameData } from './data.ts';
import { cross, dcos, dsin, mad, PI, quatFromAxes, type V3 } from './dmath.ts';
import type { MarbleBody, Rapier } from './marble.ts';
import { cm, type Peg, type Spinner } from './pieces.ts';

/**
 * A bar on a motor. The motor has limited strength, so a heavy marble shoves it aside
 * and a light one gets carried. That is where the spinner's Heft advantage comes from.
 */
export function addSpinner(R: Rapier, world: World, data: GameData, spin: Spinner, startAngle: number): RigidBody {
  const o = data.obstacles.spinner;
  const c = mad(spin.base, spin.up, cm(o.armHeightCm));
  const q = quatFromAxes(spin.t, spin.up, cross(spin.t, spin.up));
  const rot = { x: q[0], y: q[1], z: q[2], w: q[3] };
  const half = startAngle / 2;
  const [sx, sw] = [dsin(half), dcos(half)];
  // Turn by the start angle around the bar's own axle before tilting it to the track.
  const turned = {
    x: q[0] * sw - q[2] * sx,
    y: q[1] * sw + q[3] * sx,
    z: q[2] * sw + q[0] * sx,
    w: q[3] * sw - q[1] * sx,
  };
  const post = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...c).setRotation(rot));
  const arm = world.createRigidBody(
    R.RigidBodyDesc.dynamic().setTranslation(...c).setRotation(turned).setGravityScale(0).setCanSleep(false).setCcdEnabled(true),
  );
  const thick = cm(o.armHalfThicknessCm);
  world.createCollider(
    R.ColliderDesc.roundCuboid(cm(o.armHalfLengthCm) - 0.02, thick - 0.02, thick - 0.02, 0.02)
      .setMass(o.armMassGrams)
      .setFriction(data.surfaces.plastic!.friction)
      .setFrictionCombineRule(R.CoefficientCombineRule.Multiply)
      .setRestitution(0)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    arm,
  );
  const joint = world.createImpulseJoint(
    R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), post, arm, true,
  ) as InstanceType<Rapier['RevoluteImpulseJoint']>;
  const speed = 2 * PI * o.turnsPerSecond;
  joint.configureMotorModel(R.MotorModel.ForceBased);
  joint.configureMotorVelocity(speed, o.motorStrength);
  arm.setAngvel({ x: spin.up[0] * speed, y: spin.up[1] * speed, z: spin.up[2] * speed }, true);
  return arm;
}

/** The peg a marble is touching, and the flat direction from the peg to the marble. */
export function pegTouched(body: RigidBody, b: MarbleBody, pegs: readonly Peg[], data: GameData): { peg: Peg; away: V3 } | null {
  const o = data.obstacles.pegs;
  const reach = b.radius + cm(o.radiusCm) + cm(0.05);
  const p = body.translation();
  for (const peg of pegs) {
    const dx = p.x - peg.base[0], dy = p.y - peg.base[1], dz = p.z - peg.base[2];
    const h = dx * peg.up[0] + dy * peg.up[1] + dz * peg.up[2];
    if (h < 0 || h > cm(o.heightCm)) continue;
    const fx = dx - h * peg.up[0], fy = dy - h * peg.up[1], fz = dz - h * peg.up[2];
    const d = Math.sqrt(fx * fx + fy * fy + fz * fz);
    if (d <= reach && d > 1e-6) return { peg, away: [fx / d, fy / d, fz / d] };
  }
  return null;
}

/**
 * Powered pegs kick a marble away and down the course on contact. The kick is a fixed push, so light
 * marbles leave faster than heavy ones, and it grows with Bounce.
 */
export function kick(body: RigidBody, b: MarbleBody, away: V3, dir: V3, data: GameData): void {
  const o = data.obstacles.pegs;
  const k = (o.poweredKick * b.restitution) / data.stats.levels.restitution[2]!;
  const on = k * o.poweredForward;
  body.applyImpulse({ x: away[0] * k + dir[0] * on, y: away[1] * k + dir[1] * on, z: away[2] * k + dir[2] * on }, true);
}

/**
 * A marble that meets a peg nose-on can balance there, held by friction. This rolls it off sideways, to
 * whichever side it already leans, or toward the middle of the track if it is dead center.
 */
export function rollOff(body: RigidBody, b: MarbleBody, peg: Peg, away: V3, dir: V3, lateral: number, seconds: number, data: GameData): void {
  const side = cross(dir, peg.up);
  const lean = away[0] * side[0] + away[1] * side[1] + away[2] * side[2];
  const sign = Math.abs(lean) > 0.02 ? Math.sign(lean) : lateral > 0 ? -1 : 1;
  const k = sign * b.mass * data.obstacles.pegs.rollOff * seconds;
  body.applyImpulse({ x: side[0] * k, y: side[1] * k, z: side[2] * k }, true);
}
