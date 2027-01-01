/** Turns track sections into triangles for the physics engine. The display builds its own thicker version. */
import { add, cross, dcos, dsin, lerp, mad, PI, scale, type V3 } from './dmath.ts';
import { bowlDrop, cm, type FunnelSection, type Ring, type SweepSection } from './pieces.ts';

export interface Mesh {
  vertices: number[];
  indices: number[];
}

const FILLET = cm(1.2);
const FILLET_STEPS = 4;

/** Floor and walls of a channel as [across, up] pairs, left to right. Corners are rounded wider than a marble. */
export function profile(ring: Ring): [number, number][] {
  const left: [number, number][] = [[-ring.half, ring.wall]];
  for (let k = 0; k <= FILLET_STEPS; k++) {
    const a = (k / FILLET_STEPS) * (PI / 2);
    left.push([-ring.half + FILLET * (1 - dcos(a)), FILLET * (1 - dsin(a))]);
  }
  const right = left.map(([x, y]): [number, number] => [-x, y]).reverse();
  return [...left, [0, 0], ...right];
}

export const place = (ring: Ring, x: number, y: number): V3 => mad(mad(ring.c, ring.right, x), ring.up, y);

/** One mesh per surface along a channel. */
export function sweepMeshes(section: SweepSection): { surface: string; mesh: Mesh }[] {
  const out: { surface: string; mesh: Mesh }[] = [];
  const { rings } = section;
  let from = 0;
  while (from < rings.length - 1) {
    let to = from + 1;
    while (to < rings.length - 1 && rings[to]!.surface === rings[from]!.surface) to++;
    const mesh: Mesh = { vertices: [], indices: [] };
    let width = 0;
    for (let i = from; i <= to; i++) {
      const pts = profile(rings[i]!);
      width = pts.length;
      for (const [x, y] of pts) mesh.vertices.push(...place(rings[i]!, x, y));
    }
    for (let i = 0; i < to - from; i++) {
      for (let j = 0; j < width - 1; j++) {
        const a = i * width + j;
        mesh.indices.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
    if (section.capStart && from === 0) for (let j = 1; j < width - 1; j++) mesh.indices.push(0, j + 1, j);
    if (section.capEnd && to === rings.length - 1) {
      const base = (to - from) * width;
      for (let j = 1; j < width - 1; j++) mesh.indices.push(base, base + j, base + j + 1);
    }
    out.push({ surface: rings[from]!.surface, mesh });
    from = to;
  }
  return out;
}

/** A point around the bowl. Angle 0 is where the channel touches the rim; marbles circle toward positive angles. */
export function bowlPoint(f: FunnelSection, r: number, angle: number, y: number): V3 {
  return add(mad(mad(f.center, f.outward, r * dcos(angle)), f.along, r * dsin(angle)), [0, y, 0]);
}

const AROUND = 72;
const INWARD = 18;

export function funnelMesh(f: FunnelSection): Mesh {
  const mesh: Mesh = { vertices: [], indices: [] };
  // Triangles must face the marbles whichever way the bowl turns.
  const mirrored = cross(f.along, f.outward)[1] > 0;
  const grid = (rows: V3[][]): void => {
    const base = mesh.vertices.length / 3;
    const w = rows[0]!.length;
    for (const row of rows) for (const p of row) mesh.vertices.push(...p);
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < w - 1; j++) {
        const a = base + i * w + j;
        if (mirrored) mesh.indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
        else mesh.indices.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    }
  };
  const around = (fn: (angle: number) => V3, from = 0, to = 2 * PI): V3[] =>
    Array.from({ length: AROUND + 1 }, (_, k) => fn(lerp(from, to, k / AROUND)));

  const inner = f.rim - 2 * f.mouthHalf;
  const mouth = Math.sqrt(f.rim * f.rim - inner * inner);
  // Angle from the tangent point back to the inner corner of the mouth, found by halving.
  let lo = 0;
  let hi = PI / 2;
  for (let k = 0; k < 50; k++) {
    const m = (lo + hi) / 2;
    if (dsin(m) * f.rim < mouth) lo = m;
    else hi = m;
  }

  // Bowl, then the tube under it.
  const rows: V3[][] = [];
  for (let i = 0; i <= INWARD; i++) {
    const r = lerp(f.rim, f.hole, i / INWARD);
    rows.push(around((a) => bowlPoint(f, r, a, -bowlDrop(f, r))));
  }
  rows.push(around((a) => bowlPoint(f, f.hole, a, -bowlDrop(f, f.hole) - f.tube)));
  grid(rows);

  // Rim wall, open where the channel comes in.
  const end = 2 * PI - lo;
  grid([around((a) => bowlPoint(f, f.rim, a, f.wall), 0, end), around((a) => bowlPoint(f, f.rim, a, 0), 0, end)]);

  // The flat wedge between the channel's outer wall and the round rim.
  const at = (x: number, y: number, h: number): V3 => add(mad(mad(f.center, f.along, x), f.outward, y), [0, h, 0]);
  const floorIn: V3[] = [];
  const floorOut: V3[] = [];
  const wallTop: V3[] = [];
  const steps = 16;
  for (let k = 0; k <= steps; k++) {
    const x = -mouth * (1 - k / steps);
    floorIn.push(at(x, Math.sqrt(f.rim * f.rim - x * x), 0));
    floorOut.push(at(x, f.rim, 0));
    wallTop.push(at(x, f.rim, f.wall));
  }
  grid([wallTop, floorOut]);
  grid([floorOut, floorIn]);
  return mesh;
}

/** Corners of the finish line, for drawing. */
export const across = (ring: Ring, h: number): [V3, V3] => [
  add(place(ring, -ring.half, 0), scale(ring.up, h)),
  add(place(ring, ring.half, 0), scale(ring.up, h)),
];
