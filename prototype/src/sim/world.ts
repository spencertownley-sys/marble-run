import type { World } from '@dimforge/rapier3d-deterministic-compat';
import type { GameData } from './data.ts';
import { cross, mad, quatFromAxes, type V3 } from './dmath.ts';
import type { Rapier } from './marble.ts';
import { funnelMesh, sweepMeshes, type Mesh } from './mesh.ts';
import { cm, type Peg } from './pieces.ts';
import type { Track } from './track.ts';

/** Builds the fixed parts of a race: gravity, step size, track surface and pegs. */
export function buildWorld(R: Rapier, data: GameData, track: Track): World {
  const world = new R.World({ x: 0, y: -data.physics.gravity, z: 0 });
  world.timestep = 1 / data.physics.stepsPerSecond / data.physics.halfSteps;
  world.numSolverIterations = data.physics.solverIterations;
  world.integrationParameters.normalizedPredictionDistance = data.physics.contactMargin;

  const addMesh = (mesh: Mesh, surface: string): void => {
    world.createCollider(
      R.ColliderDesc.trimesh(new Float32Array(mesh.vertices), new Uint32Array(mesh.indices), R.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(data.surfaces[surface]!.friction)
        .setFrictionCombineRule(R.CoefficientCombineRule.Multiply)
        .setRestitution(0)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    );
  };
  for (const section of track.sections) {
    if (section.kind === 'funnel') addMesh(funnelMesh(section), section.surface);
    else for (const { surface, mesh } of sweepMeshes(section)) addMesh(mesh, surface);
  }
  for (const peg of track.pegs) addPeg(R, world, data, peg);
  return world;
}

function addPeg(R: Rapier, world: World, data: GameData, peg: Peg): void {
  const half = cm(data.obstacles.pegs.heightCm) / 2;
  const c = mad(peg.base, peg.up, half);
  // Any two directions at right angles to the peg will do.
  const side: V3 = cross(peg.up, [0, 0, 1]);
  const k = 1 / Math.sqrt(side[0] * side[0] + side[1] * side[1] + side[2] * side[2]);
  const x: V3 = [side[0] * k, side[1] * k, side[2] * k];
  const q = quatFromAxes(x, peg.up, cross(x, peg.up));
  world.createCollider(
    R.ColliderDesc.cylinder(half, cm(data.obstacles.pegs.radiusCm))
      .setTranslation(...c)
      .setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] })
      .setFriction(data.obstacles.pegs.friction)
      .setFrictionCombineRule(R.CoefficientCombineRule.Multiply)
      // Powered pegs are springy themselves, so there a dull marble bounces off as hard as a lively one.
      .setRestitution(peg.powered ? data.obstacles.pegs.poweredRestitution : 0)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
  );
}
