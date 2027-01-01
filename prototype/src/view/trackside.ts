/** Places the fixed cameras along a track: clear of the wood, on the outside of curves, each with a good stretch to cover. */
import { add, clamp, dcos, dot, dsin, length, normalize, PI, scale, sub, type V3 } from '../sim/dmath.ts';
import { bowlPoint } from '../sim/mesh.ts';
import { bowlDrop, cm } from '../sim/pieces.ts';
import { featureAt, type Track } from '../sim/track.ts';
import type { Sight } from './sight.ts';

/** One camera for about every 1.5 m of real track. */
const SPACING = cm(150);
const STEP = cm(8);
const FAR = 11.5;
/** Any closer and the camera has to whip round as marbles go by. */
const NEAR = 3.6;
/** A marble passing right under a camera would spin the picture, so cameras stand off to the side. */
const STAND_OFF = 0.75;

/** A spot on the track a marble passes through. */
interface Sample {
  s: number;
  /** Places across the track a marble could be. */
  at: V3[];
  mid: V3;
  t: V3;
}

export interface Spot {
  pos: V3;
  /** The stretch it covers. */
  s0: number;
  s1: number;
}

const flat = (v: V3): V3 => [v[0], 0, v[2]];

export function samplesOf(track: Track): Sample[] {
  const out: Sample[] = [];
  // Just above the middle of a marble, so more than half of it shows over a wall.
  const lift: V3 = [0, cm(1), 0];
  let next = 0;
  for (const sec of track.sections) {
    if (sec.kind === 'funnel') {
      const around = [0, 1, 2, 3, 4, 5].map((k) => {
        const r = (sec.rim + sec.hole) / 2;
        return add(bowlPoint(sec, r, (k * PI) / 3, -bowlDrop(sec, r)), lift);
      });
      for (let s = sec.s0; s < sec.s1; s += STEP) out.push({ s, at: around, mid: sec.center, t: sec.along });
      next = sec.s1;
      continue;
    }
    for (const r of sec.rings) {
      if (r.s < next || r.s > track.finishS) continue;
      next = r.s + STEP;
      const side = scale(r.right, Math.max(0, r.half - cm(1.6)));
      const mid = add(r.c, lift);
      out.push({ s: r.s, at: [mid, add(mid, side), sub(mid, side)], mid, t: r.t });
    }
  }
  return out;
}

/** True if this spot sees the whole width of the track there, from close enough and not from right above. */
export const covers = (sight: Sight, pos: V3, p: Sample): boolean =>
  length(sub(pos, p.mid)) < FAR && length(sub(pos, p.mid)) > NEAR && Math.hypot(pos[0] - p.mid[0], pos[2] - p.mid[2]) > (pos[1] - p.mid[1]) * STAND_OFF && p.at.filter((q) => sight.clear(pos, q)).length >= p.at.length * 0.8;

/** Points to the outside of a curve. Zero on a straight. */
function outsideOf(track: Track, near: Sample[], middle: V3): V3 {
  const bends = near.filter((p) => (featureAt(track, p.s)?.kind === 'curve'));
  if (bends.length * 3 < near.length) return [0, 0, 0];
  const center = scale(bends.reduce<V3>((sum, p) => add(sum, p.mid), [0, 0, 0]), 1 / bends.length);
  const away = sub(center, middle);
  return length(away) < 0.3 ? [0, 0, 0] : normalize(flat(away));
}

export function placeTrackside(track: Track, sight: Sight): Spot[] {
  const samples = samplesOf(track);
  const count = Math.max(1, Math.round(track.finishS / SPACING));
  const gap = track.finishS / count;
  const spots: Spot[] = [];
  // Back from the finish, so every camera takes its side from the one that matters most.
  for (let k = count - 1; k >= 0; k--) {
    const goal = (k + 0.5) * gap;
    const near = samples.filter((p) => Math.abs(p.s - goal) <= gap / 2);
    const middle = scale(near.reduce<V3>((sum, p) => add(sum, p.mid), [0, 0, 0]), 1 / near.length);
    const outside = outsideOf(track, near, middle);
    const join = near[near.length - 1]!.mid;
    const from = spots[0] ? normalize(flat(sub(join, spots[0].pos))) : null;
    let best: Spot | null = null;
    let top = -Infinity;
    for (let a = 0; a < 16; a++) {
      const way: V3 = [dcos((a * PI) / 8), 0, dsin((a * PI) / 8)];
      for (const far of [3.5, 5, 6.5]) {
        for (const high of [2.4, 3.4, 4.6]) {
          const pos = add(add(middle, scale(way, far)), [0, high, 0]);
          if (!sight.room(pos)) continue;
          const spot = stretch(samples, goal, (p) => covers(sight, pos, p), pos);
          if (!spot) continue;
          const reach = clamp(spot.s1 - spot.s0, 0, gap * 1.6) / gap;
          const close = near.reduce((sum, p) => sum + length(sub(pos, p.mid)), 0) / near.length;
          // Stay on the same side as the next camera, so marbles keep crossing the picture the same way.
          const flips = from && dot(from, normalize(flat(sub(join, pos)))) < 0 ? 1.5 : 0;
          const score = reach * 4 + dot(way, outside) * 1.2 - close * 0.22 - flips;
          if (score <= top) continue;
          top = score;
          best = spot;
        }
      }
    }
    if (best) spots.unshift(best);
  }
  return spots;
}

/** The unbroken run of track around `goal` that a camera covers. */
function stretch(samples: Sample[], goal: number, ok: (p: Sample) => boolean, pos: V3): Spot | null {
  let from = samples.findIndex((p) => p.s >= goal);
  if (from < 0) from = samples.length - 1;
  if (!ok(samples[from]!)) return null;
  let a = from;
  let b = from;
  // One bad sample is a blink, such as passing under a crossing. Two in a row end the stretch.
  const good = (k: number): boolean => k >= 0 && k < samples.length && ok(samples[k]!);
  while (good(a - 1) || good(a - 2)) a--;
  while (good(b + 1) || good(b + 2)) b++;
  return { pos, s0: samples[a]!.s, s1: samples[b]!.s };
}
