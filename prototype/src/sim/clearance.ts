/** Finds places where one part of a track runs into another. */
import { bowlDrop, cm, type FunnelSection, type Ring } from './pieces.ts';
import type { Track } from './track.ts';

/** Two pieces that touch, in track order. */
export interface Clash {
  a: number;
  b: number;
}

/** Stretches this close along the track are neighbors, and are allowed to touch. */
const NEIGHBORS = cm(50);
const SPACE = cm(1);

/** Side by side is fine. One above the other needs room for walls and a marble. */
function ringsClash(a: Ring, b: Ring): boolean {
  const dx = a.c[0] - b.c[0], dz = a.c[2] - b.c[2];
  const reach = a.half + b.half + cm(0.5);
  if (dx * dx + dz * dz >= reach * reach) return false;
  const [top, low] = a.c[1] > b.c[1] ? [a, b] : [b, a];
  return top.c[1] - low.c[1] <= low.wall + SPACE;
}

function bowlClash(f: FunnelSection, r: Ring): boolean {
  const dx = r.c[0] - f.center[0], dz = r.c[2] - f.center[2];
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= f.rim + r.half + cm(0.5)) return false;
  const near = Math.max(0, d - r.half);
  const under = f.center[1] - bowlDrop(f, Math.max(f.hole, near)) - (near < f.hole ? f.tube : 0);
  const clearBelow = r.c[1] + r.wall + SPACE < under;
  const clearAbove = r.c[1] > f.center[1] + f.wall + SPACE;
  return !clearBelow && !clearAbove;
}

/** The first clash along the track, or null. */
export function findClash(track: Track): Clash | null {
  const rings = track.sections.flatMap((s) => (s.kind === 'sweep' ? s.rings.filter((_, i, all) => i % 2 === 0 || i === all.length - 1) : []));
  const bowls = track.sections.filter((s) => s.kind === 'funnel');
  for (let j = 0; j < rings.length; j++) {
    const b = rings[j]!;
    for (let i = 0; i < j; i++) {
      const a = rings[i]!;
      if (b.s - a.s < NEIGHBORS) break;
      if (ringsClash(a, b)) return { a: a.piece, b: b.piece };
    }
  }
  for (const f of bowls) {
    for (const r of rings) {
      // The road in meets the rim, and the catcher sits right under the hole.
      if (r.piece === f.piece || (r.s <= f.s0 && f.s0 - r.s < NEIGHBORS)) continue;
      if (bowlClash(f, r)) return { a: Math.min(f.piece, r.piece), b: Math.max(f.piece, r.piece) };
    }
  }
  for (const [k, f] of bowls.entries()) {
    for (const g of bowls.slice(k + 1)) {
      const dx = f.center[0] - g.center[0], dz = f.center[2] - g.center[2];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < f.rim + g.rim + SPACE && Math.abs(f.center[1] - g.center[1]) < bowlDrop(f, f.hole) + f.tube + g.wall + SPACE) return { a: f.piece, b: g.piece };
    }
  }
  return null;
}
