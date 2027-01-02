/** Can this camera see that marble? Plain triangles from the track, sorted into a flat grid so each check is quick. */
import { dot, sub, type V3 } from '../sim/dmath.ts';
import { funnelMesh, place } from '../sim/mesh.ts';
import { cm, type Ring } from '../sim/pieces.ts';
import type { Track } from '../sim/track.ts';
import type { Solid } from './scenery.ts';

const THICK = cm(0.5);
const CELL = 1;
/** Sides of see-through plastic you can still follow a marble through. */
const MAX_HAZE = 3;

/** Spirals are drawn see-through, by the same rule as track-mesh.ts. */
const seeThrough = (track: Track, piece: number): boolean => {
  const p = track.pieces[piece]!;
  return p.color !== undefined && Math.abs(p.settings?.angle ?? 0) > 360;
};

/** The outline of a channel: outside, over the wall, across the floor, and back up. */
const outline = (r: Ring): V3[] => [
  place(r, -r.half - THICK, -THICK), place(r, -r.half - THICK, r.wall), place(r, -r.half, r.wall), place(r, -r.half, 0),
  place(r, r.half, 0), place(r, r.half, r.wall), place(r, r.half + THICK, r.wall), place(r, r.half + THICK, -THICK), place(r, -r.half - THICK, -THICK),
];

/** A flat face, by its four corners in order. */
type Face = [V3, V3, V3, V3];
const SIDES = 12;

/** The sides and top of a piece of furniture. Nobody looks at a race from under the floor. */
function facesOf({ lo, hi, round }: Solid): Face[] {
  const [x, z] = [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2];
  const corners = round
    ? Array.from({ length: SIDES }, (_, k): [number, number] => {
      const a = (k * 2 * Math.PI) / SIDES;
      return [x + (Math.cos(a) * (hi[0] - lo[0])) / 2, z + (Math.sin(a) * (hi[2] - lo[2])) / 2];
    })
    : [[lo[0], lo[2]], [hi[0], lo[2]], [hi[0], hi[2]], [lo[0], hi[2]]] as [number, number][];
  const up = ([cx, cz]: [number, number], y: number): V3 => [cx, y, cz];
  return corners.flatMap((a, k): Face[] => {
    const b = corners[(k + 1) % corners.length]!;
    const middle: V3 = [x, hi[1], z];
    return [[up(a, lo[1]), up(b, lo[1]), up(b, hi[1]), up(a, hi[1])], [up(a, hi[1]), up(b, hi[1]), middle, middle]];
  });
}

export class Sight {
  private readonly tris: number[] = [];
  private readonly hazy: boolean[] = [];
  private readonly grid = new Map<number, number[]>();
  private readonly stamp: Int32Array;
  private check = 0;
  private readonly rings: Ring[] = [];
  private readonly solids: readonly Solid[];

  /** `solids` is the furniture, where there is any. */
  constructor(track: Track, solids: readonly Solid[] = []) {
    this.solids = solids;
    for (const [a, b, c, d] of solids.flatMap(facesOf)) {
      this.add(a, b, c, false);
      this.add(a, c, d, false);
    }
    for (const sec of track.sections) {
      if (sec.kind === 'funnel') {
        const { vertices: v, indices } = funnelMesh(sec);
        const at = (k: number): V3 => [v[k * 3]!, v[k * 3 + 1]!, v[k * 3 + 2]!];
        for (let i = 0; i < indices.length; i += 3) this.add(at(indices[i]!), at(indices[i + 1]!), at(indices[i + 2]!), false);
        continue;
      }
      // Curves have a ring every centimeter. Every third one is plenty here.
      const keep = sec.rings.filter((r, i, all) => i % 3 === 0 || i === all.length - 1 || r.piece !== all[i + 1]!.piece);
      this.rings.push(...keep);
      for (let i = 1; i < keep.length; i++) {
        const a = outline(keep[i - 1]!);
        const b = outline(keep[i]!);
        const hazy = seeThrough(track, keep[i]!.piece);
        for (let j = 1; j < a.length; j++) {
          this.add(a[j - 1]!, a[j]!, b[j - 1]!, hazy);
          this.add(a[j]!, b[j]!, b[j - 1]!, hazy);
        }
      }
    }
    this.stamp = new Int32Array(this.hazy.length);
  }

  /** True if nothing solid is between two points, and not too much plastic. */
  clear(from: V3, to: V3): boolean {
    return this.haze(from, to) <= MAX_HAZE;
  }

  /** Sides of see-through plastic in the way, or Infinity if something solid is. */
  haze(from: V3, to: V3): number {
    this.check++;
    let haze = 0;
    const d = sub(to, from);
    const steps = Math.max(1, Math.ceil((Math.hypot(d[0], d[2]) / CELL) * 3));
    let last = NaN;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const key = this.key(from[0] + d[0] * u, from[2] + d[2] * u);
      if (key === last) continue;
      last = key;
      for (const t of this.grid.get(key) ?? []) {
        if (this.stamp[t] === this.check) continue;
        this.stamp[t] = this.check;
        if (!this.hits(t, from, d)) continue;
        if (!this.hazy[t]) return Infinity;
        haze++;
      }
    }
    return haze;
  }

  /** True if a camera here has room around it: not inside wood or furniture, not under the track, not on the table. */
  room(p: V3, space = 0.35): boolean {
    if (p[1] < 0.5) return false;
    if (this.solids.some((s) => p.every((v, k) => v > s.lo[k]! - space && v < s.hi[k]! + space))) return false;
    for (const r of this.rings) {
      const d = sub(p, r.c);
      if (Math.abs(dot(d, r.t)) > 0.6 || Math.abs(dot(d, r.right)) > r.half + space) continue;
      const up = dot(d, r.up);
      if (up < 0.15 + space) {
        // Well below and looking up at a floor is no use either.
        return false;
      }
    }
    return true;
  }

  private key(x: number, z: number): number {
    return Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  }

  private add(a: V3, b: V3, c: V3, hazy: boolean): void {
    const t = this.hazy.length;
    this.tris.push(...a, ...b, ...c);
    this.hazy.push(hazy);
    const x = [a[0], b[0], c[0]].map((v) => Math.floor(v / CELL));
    const z = [a[2], b[2], c[2]].map((v) => Math.floor(v / CELL));
    for (let i = Math.min(...x); i <= Math.max(...x); i++) {
      for (let j = Math.min(...z); j <= Math.max(...z); j++) {
        const key = i * 4096 + j;
        const list = this.grid.get(key);
        if (list) list.push(t);
        else this.grid.set(key, [t]);
      }
    }
  }

  /** The usual line and triangle test. */
  private hits(t: number, from: V3, d: V3): boolean {
    const v = this.tris;
    const o = t * 9;
    const ax = v[o]!, ay = v[o + 1]!, az = v[o + 2]!;
    const e1x = v[o + 3]! - ax, e1y = v[o + 4]! - ay, e1z = v[o + 5]! - az;
    const e2x = v[o + 6]! - ax, e2y = v[o + 7]! - ay, e2z = v[o + 8]! - az;
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return false;
    const sx = from[0] - ax, sy = from[1] - ay, sz = from[2] - az;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return false;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (w < 0 || u + w > 1) return false;
    const at = (e2x * qx + e2y * qy + e2z * qz) / det;
    return at > 0.001 && at < 0.999;
  }
}
