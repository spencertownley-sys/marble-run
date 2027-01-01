/** Works out where a marble is along the track. Each marble keeps a cursor, so this is a short walk each step. */
import { clamp, type V3 } from './dmath.ts';
import { bowlDrop, cm } from './pieces.ts';
import type { Track } from './track.ts';

export interface Cursor {
  section: number;
  ring: number;
  s: number;
  lateral: number;
  height: number;
  onSurface: boolean;
  outside: boolean;
  surface: string;
  /** Downhill direction at this spot. */
  dir: V3;
  right: V3;
  up: V3;
  /** How sharply the channel turns here, per unit of length. Above zero turns right. */
  bend: number;
}

export const newCursor = (): Cursor => ({
  section: 0, ring: 0, s: 0, lateral: 0, height: 0, onSurface: true, outside: false, surface: 'wood', dir: [1, 0, 0],
  right: [0, 0, 1], up: [0, 1, 0], bend: 0,
});

const TOO_HIGH = cm(14);
const TOO_LOW = -cm(1.5);

export function locate(track: Track, cur: Cursor, x: number, y: number, z: number, radius: number): void {
  const sec = track.sections[cur.section]!;
  if (sec.kind === 'funnel') {
    const dx = x - sec.center[0];
    const dy = y - sec.center[1];
    const dz = z - sec.center[2];
    const r = Math.sqrt(dx * dx + dz * dz);
    const bottom = -bowlDrop(sec, sec.hole) - sec.tube;
    if (dy < bottom) {
      cur.section++;
      cur.ring = 0;
      locate(track, cur, x, y, z, radius);
      return;
    }
    cur.s = sec.s0 + (sec.s1 - sec.s0) * clamp((sec.rim - r) / (sec.rim - sec.hole), 0, 1);
    cur.height = dy + bowlDrop(sec, r);
    cur.lateral = r;
    cur.onSurface = r > sec.hole && cur.height < radius * 1.45;
    cur.outside = r > sec.rim * 1.5 || cur.height > TOO_HIGH || (r > sec.hole && cur.height < TOO_LOW);
    cur.surface = sec.surface;
    // Around the bowl, the way marbles circle.
    const side = sec.along[0] * sec.outward[2] - sec.along[2] * sec.outward[0];
    const k = (side > 0 ? 1 : -1) / Math.max(r, 1e-6);
    cur.dir = [dz * k, 0, -dx * k];
    cur.right = [0, 0, 1];
    cur.up = [0, 1, 0];
    cur.bend = 0;
    return;
  }

  const { rings } = sec;
  const last = rings.length - 2;
  let i = Math.min(cur.ring, last);
  const ahead = (k: number): number => {
    const q = rings[k]!;
    return (x - q.c[0]) * q.t[0] + (y - q.c[1]) * q.t[1] + (z - q.c[2]) * q.t[2];
  };
  while (i < last && ahead(i + 1) >= 0) i++;
  while (i > 0 && ahead(i) < 0) i--;
  const d0 = ahead(i);
  const d1 = ahead(i + 1);
  if (d1 >= 0 && cur.section + 1 < track.sections.length) {
    cur.section++;
    cur.ring = 0;
    locate(track, cur, x, y, z, radius);
    return;
  }
  cur.ring = i;
  const a = rings[i]!;
  const b = rings[i + 1]!;
  const u = clamp(d0 / (d0 - d1), 0, 1);
  const rx = x - (a.c[0] + (b.c[0] - a.c[0]) * u);
  const ry = y - (a.c[1] + (b.c[1] - a.c[1]) * u);
  const rz = z - (a.c[2] + (b.c[2] - a.c[2]) * u);
  cur.s = a.s + (b.s - a.s) * u;
  cur.lateral = rx * a.right[0] + ry * a.right[1] + rz * a.right[2];
  cur.height = rx * a.up[0] + ry * a.up[1] + rz * a.up[2];
  const half = a.half + (b.half - a.half) * u;
  cur.onSurface = cur.height < radius * 1.3 || Math.abs(cur.lateral) > half - cm(1.2);
  cur.outside = Math.abs(cur.lateral) > half + radius || cur.height < TOO_LOW || cur.height > TOO_HIGH;
  cur.surface = a.surface;
  cur.dir = a.t;
  cur.right = a.right;
  cur.up = a.up;
  cur.bend = (b.t[0] * a.right[0] + b.t[1] * a.right[1] + b.t[2] * a.right[2]) / (b.s - a.s);
}
