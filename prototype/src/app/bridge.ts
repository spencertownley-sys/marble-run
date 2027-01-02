/**
 * Fills the gap between two open ends with a bend, a straight and a bend, sloping evenly down from one to the other.
 * When the drop is big and the gap is short, it winds down in loops. No display code.
 */
import type { V3 } from '../sim/dmath.ts';
import type { Part } from './parts.ts';

/** An open end: where it is, which way marbles travel there, and how steeply. File units, degrees. */
export interface Open {
  at: V3;
  yaw: number;
  slope: number;
}

const RADII = [20, 28, 14, 40];
const MOST_LOOPS = 4;
/** Any flatter and marbles stop. Any steeper and they fly. */
const FLATTEST = 1.5;
const STEEPEST = 16;
const NICEST = 5;
/** Pieces can't be shorter than this. */
const SHORTEST = 2;
const LEAST_TURN = 0.05;

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;
const tan = (d: number): number => Math.tan(rad(d));
const around = (d: number): number => {
  const a = ((d % 360) + 360) % 360;
  return a > 360 - LEAST_TURN ? 0 : a;
};

interface Leg {
  length: number;
  /** Degrees turned, or 0 for a straight. */
  angle: number;
  radius: number;
}

/** The flat shape of one way across, or null if the circles are too close for it. Left turns are 1, right turns -1. */
function across(from: Open, to: Open, r: number, first: 1 | -1, last: 1 | -1, loops: number): Leg[] | null {
  const center = (o: Open, side: number): [number, number] => [o.at[0] - Math.sin(rad(o.yaw)) * r * side, o.at[1] + Math.cos(rad(o.yaw)) * r * side];
  const a = center(from, first);
  const b = center(to, last);
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const apart = Math.hypot(dx, dy);
  if (first !== last && apart < 2 * r) return null;
  const straight = first === last ? apart : Math.sqrt(apart * apart - 4 * r * r);
  const way = deg(Math.atan2(dy, dx)) + (first === last ? 0 : first * deg(Math.atan2(2 * r, straight)));
  const bend = (degrees: number, side: number): Leg => ({ length: rad(degrees) * r, angle: degrees * side, radius: r });
  const legs = [
    bend(around(first * (way - from.yaw)) + loops * 360, first),
    { length: straight, angle: 0, radius: 0 },
    bend(around(last * (to.yaw - way)), last),
  ].filter((l) => (l.radius > 0 ? Math.abs(l.angle) > LEAST_TURN : l.length > 0.01));
  if (legs.some((l) => l.radius === 0 && l.length < SHORTEST)) return null;
  const [only] = legs;
  // One straight on its own has no slope left to choose, so it is cut in two.
  if (legs.length === 1 && only!.radius === 0 && only!.length >= SHORTEST * 2) return [only!, only!].map((l) => ({ ...l, length: l.length / 2 }));
  return legs.length >= 2 ? legs : null;
}

/** Ways to get from one end to the other, best first. Says why if there are none. */
export function bridges(from: Open, to: Open): Part[][] | string {
  const drop = from.at[2] - to.at[2];
  const found: { cost: number; parts: Part[] }[] = [];
  let tooFlat = false;
  for (const r of RADII) {
    for (const first of [1, -1] as const) {
      for (const last of [1, -1] as const) {
        for (let loops = 0; loops <= MOST_LOOPS; loops++) {
          const legs = across(from, to, r, first, last, loops);
          if (!legs) continue;
          // The ends keep their own slopes. Everything between shares one, chosen to lose exactly the right height.
          const ends = (tan(from.slope) * legs[0]!.length + tan(to.slope) * legs.at(-1)!.length) / 2;
          const between = legs.reduce((sum, l) => sum + l.length, 0) - (legs[0]!.length + legs.at(-1)!.length) / 2;
          const slope = deg(Math.atan((drop - ends) / between));
          if (slope < FLATTEST) tooFlat = true;
          if (slope < FLATTEST || slope > STEEPEST) continue;
          const parts = legs.map((l, i): Part => {
            const slopes = { slopeIn: i === 0 ? from.slope : slope, slopeOut: i === legs.length - 1 ? to.slope : slope };
            return l.radius > 0
              ? { type: 'banked_curve', material: 'plastic', color: '#1E5AA8', settings: { radius: l.radius, angle: l.angle, bank: l.radius < 18 ? 12 : 18, ...slopes } }
              : { type: 'straight', material: 'wood', settings: { length: l.length, ...slopes } };
          });
          found.push({ cost: legs.reduce((sum, l) => sum + l.length, 0) + Math.abs(slope - NICEST) * 12 + Math.max(0, slope - NICEST) ** 2 * 4, parts });
        }
      }
    }
  }
  if (found.length === 0) {
    return tooFlat ? 'The next part is too high to reach. Raise this one, or lower that one.' : 'Too steep to join. Move them further apart.';
  }
  return found.sort((a, b) => a.cost - b.cost).map((f) => f.parts);
}
