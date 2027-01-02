/** What furniture is where. Positions only, so cameras, supports and tests can use it without drawing anything. */
import house from '../../../data/places/house.json';
import type { V3 } from '../sim/dmath.ts';
import { cm, toWorld } from '../sim/pieces.ts';
import type { Track } from '../sim/track.ts';

interface Common {
  name: string;
  color: string;
  /** More of the same, each this far from the last. */
  repeat?: { times: number; by: number[] };
}
/** In real centimeters: x to the right, y to the back, z up. */
type Thing = Common & ({ from: number[]; to: number[] } | { at: number[]; radius: number; height: number });

interface Place {
  /** The furniture is arranged around one track, which starts here. */
  gate: number[];
  air: string;
  fog: number[];
  /** Where one camera sees the whole place from. */
  wide: { at: number[]; look: number[] };
  things: Thing[];
}

/** A box in the 10x world, or a round thing filling that box. */
export interface Solid {
  name: string;
  color: string;
  lo: V3;
  hi: V3;
  round: boolean;
}

export interface Scenery {
  solids: readonly Solid[];
  /** Color of the far distance. */
  air: string;
  fog: readonly [near: number, far: number];
  wide: { at: V3; look: V3 };
}

function solidsOf(thing: Thing): Solid[] {
  const round = 'radius' in thing;
  const from = round ? [thing.at[0]! - thing.radius, thing.at[1]! - thing.radius, thing.at[2]!] : thing.from;
  const to = round ? [thing.at[0]! + thing.radius, thing.at[1]! + thing.radius, thing.at[2]! + thing.height] : thing.to;
  const { times, by } = thing.repeat ?? { times: 1, by: [0, 0, 0] };
  return Array.from({ length: times }, (_, k) => {
    const a = toWorld(from.map((v, i) => v + by[i]! * k) as V3);
    const b = toWorld(to.map((v, i) => v + by[i]! * k) as V3);
    // Back to front flips between the file and the world.
    return { name: thing.name, color: thing.color, lo: [a[0], a[1], b[2]], hi: [b[0], b[1], a[2]], round };
  });
}

const read = (p: Place): { gate: number[]; scenery: Scenery } => ({
  gate: p.gate,
  scenery: {
    solids: p.things.flatMap(solidsOf), air: p.air, fog: [cm(p.fog[0]!), cm(p.fog[1]!)],
    wide: { at: toWorld(p.wide.at as V3), look: toWorld(p.wide.look as V3) },
  },
});
const PLACES: Record<string, ReturnType<typeof read>> = { house: read(house) };

/** The room a track runs through, or null if it just stands on a table, as a copy that starts somewhere else does. */
export function sceneryOf(track: Track): Scenery | null {
  const place = Object.hasOwn(PLACES, track.place) ? PLACES[track.place]! : null;
  return place?.gate.every((v, i) => v === track.pieces[0]!.pos[i]) ? place.scenery : null;
}

/** The height a post stands on below this spot: the nearest furniture, or the floor. */
export function groundUnder(solids: readonly Solid[], [x, y, z]: V3): number {
  let top = 0;
  for (const s of solids) {
    if (s.hi[1] <= top || s.hi[1] > y) continue;
    if (x >= s.lo[0] && x <= s.hi[0] && z >= s.lo[2] && z <= s.hi[2]) top = s.hi[1];
  }
  return top;
}
