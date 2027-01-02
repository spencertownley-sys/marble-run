/** The built-in levels, written as lists of pieces. `npm run track` turns them into track files. */
import { houseRun } from './house.ts';
import { loadGameData } from './node-data.ts';
import type { V3 } from '../src/sim/dmath.ts';
import { loadTrack } from '../src/sim/track.ts';
import { Turtle, type RawTrack } from '../src/sim/turtle.ts';

export interface Level {
  id: string;
  name: string;
  /** One line for the level picker. */
  about: string;
  uuid: string;
  place: string;
  /** How long a marble usually takes, from `npm run check-track`. */
  seconds: number;
  /** How often the lead changes in a typical race, from the same place. */
  leadChanges: number;
  /** Where the gate stands. Left out, the track is centered and set down on the table by itself. */
  start?: V3;
  lay(t: Turtle): void;
}

const red = { material: 'plastic', color: '#c4342b' };
const blue = { material: 'plastic', color: '#1e5aa8' };
const green = { material: 'plastic', color: '#22784a' };
const steel = { material: 'metal', color: '#8b939c' };
const gravel = { material: 'gravel', color: '#8a7d6b' };

/** A piece at one steady slope. */
const at = (slope: number): { slopeIn: number; slopeOut: number } => ({ slopeIn: slope, slopeOut: slope });
/** A channel that stays this wide from end to end. */
const wide = (width: number): { widthIn: number; width: number; widthOut: number } => ({ widthIn: width, width, widthOut: width });

// All of these are laid out like seats in a theatre: high at the back, finish at the front, so cameras see every level.
// `npm run fairness` is the judge of any change here.

const kitchenTable: Level = {
  id: 'kitchen-table',
  name: 'The Kitchen Table',
  about: 'Pegs at both ends and a long roll in between. Nobody is safe until the last row.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a01',
  place: 'tabletop',
  seconds: 33,
  leadChanges: 5,
  start: [-120, 90, 110.3],
  // - Pegs start right after the gate and scatter the field.
  // - The opening turn is wide, because front-runners always reach it at about the same second.
  // - The spinner comes early. Its angle differs every race, so it shifts the timing of everything after it.
  // - The wide spiral only costs speed at its mouth. The hard corners come later.
  // - A second peg field before the finish lets a marble that is behind still win.
  lay(t) {
    t.add('start_gate', { slopeIn: 7, slopeOut: 7.5 });
    t.add('peg_field', { length: 139, rows: 26, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, slopeIn: 6.5, slopeOut: 6.5, widthIn: 18 });
    t.add('ramp', { length: 36, slopeIn: 6.5, slopeOut: 3 });
    t.add('banked_curve', { radius: 46, angle: -90, bank: 18, slopeIn: 3, slopeOut: 2.7 }, blue);
    t.add('straight', { length: 10, slopeIn: 2.7, slopeOut: 2.6 });
    t.add('banked_curve', { radius: 46, angle: -90, bank: 18, slopeIn: 2.6, slopeOut: 2.4 }, blue);
    t.add('spinner', { length: 46, slopeIn: 2.4, slopeOut: 3.6 });
    t.add('straight', { length: 99, slopeIn: 3.6, slopeOut: 3.0 });
    t.add('banked_curve', { radius: 25, angle: 540, bank: 18, slopeIn: 1.9, slopeOut: 1.9 }, blue);
    t.add('straight', { length: 88, slopeIn: 2.4, slopeOut: 3 });
    t.add('swirl_funnel', { turn: -1, rim: 20, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 180, slopeOut: 3 }, red);
    t.add('straight', { length: 105, slopeIn: 3, slopeOut: 3.4 });
    t.add('curve', { radius: 15, angle: 180, slopeIn: 2.6, slopeOut: 2.4 }, blue);
    t.add('straight', { length: 166, slopeIn: 2.6, slopeOut: 3.6 });
    t.add('banked_curve', { radius: 20, angle: -180, bank: 18, slopeIn: 1.9, slopeOut: 1.9 }, blue);
    t.add('straight', { length: 90, slopeIn: 2.4, slopeOut: 7 });
    t.add('peg_field', { length: 117, rows: 21, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, slopeIn: 7, slopeOut: 8 });
    t.add('finish_line', { slopeIn: 8, slopeOut: 1 });
  },
};

const bookshelfDrop: Level = {
  id: 'bookshelf-drop',
  name: 'Bookshelf Drop',
  about: 'Shelf to shelf to shelf: four steep drops, pegs on every landing, over in about 20 seconds.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a02',
  place: 'bookshelf',
  seconds: 20,
  leadChanges: 4,
  lay(t) {
    const shelf = { ...wide(16), wall: 5 };
    t.add('start_gate', at(8));
    t.add('straight', { ...shelf, widthIn: 18, length: 60, slopeIn: 8, slopeOut: 5 });
    for (const turn of [-180, 180, -180, 0]) {
      t.add('ramp', { ...shelf, length: 30, slopeIn: 5, slopeOut: 36 }, steel);
      t.add('ramp', { ...shelf, length: 30, slopeIn: 36, slopeOut: 5 }, steel);
      t.add('peg_field', { ...shelf, length: 110, rows: 6, rowGap: 9, pegGap: 4.8, poweredEvery: 0, pegStart: 40, ...at(5) });
      t.add('straight', { ...shelf, length: 60, ...at(4) });
      if (turn) t.add('banked_curve', { ...shelf, radius: 26, angle: turn, bank: 22, ...at(4) }, red);
    }
    t.add('finish_line', { slopeIn: 4, slopeOut: 1, ...wide(16) });
  },
};

const deskCorkscrew: Level = {
  id: 'desk-corkscrew',
  name: 'The Corkscrew',
  about: 'Two tall spirals, one turning left and one turning right, with pegs at the top, middle and bottom.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a03',
  place: 'desk',
  seconds: 26,
  leadChanges: 3,
  lay(t) {
    t.add('start_gate', at(7));
    t.add('peg_field', { length: 70, rows: 11, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, ...at(6.5), widthIn: 18, widthOut: 9 });
    t.add('banked_curve', { ...wide(9), radius: 30, angle: -1260, bank: 20, ...at(4) }, blue);
    t.add('straight', { length: 30, ...at(4), widthIn: 9 });
    t.add('peg_field', { length: 70, rows: 10, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, ...at(6), widthOut: 9 });
    t.add('banked_curve', { ...wide(9), radius: 24, angle: 1260, bank: 20, ...at(4) }, red);
    t.add('straight', { length: 30, slopeIn: 4, slopeOut: 7, widthIn: 9 });
    t.add('peg_field', { length: 90, rows: 15, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, ...at(7) });
    t.add('finish_line', { slopeIn: 7, slopeOut: 1 });
  },
};

const mixingBowls: Level = {
  id: 'mixing-bowls',
  name: 'The Mixing Bowls',
  about: 'Four bowls in a row, each smaller than the last. First in is not always first out.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a04',
  place: 'tabletop',
  seconds: 25,
  leadChanges: 16,
  lay(t) {
    t.add('start_gate', at(7));
    t.add('ramp', { length: 60, slopeIn: 7, slopeOut: 4, widthIn: 18, taperIn: 40 });
    t.add('swirl_funnel', { turn: -1, rim: 28, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 0, slopeOut: 4 }, red);
    t.add('straight', { length: 60, ...at(4) });
    t.add('swirl_funnel', { turn: -1, rim: 24, gradeRim: 0.06, gradeHole: 1.1, exitTurn: -180, slopeOut: 4 }, blue);
    t.add('straight', { length: 60, ...at(4) });
    t.add('swirl_funnel', { turn: 1, rim: 20, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 0, slopeOut: 4 }, green);
    t.add('straight', { length: 60, ...at(4) });
    t.add('swirl_funnel', { turn: 1, rim: 16, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 180, slopeOut: 6 }, red);
    t.add('peg_field', { length: 80, rows: 12, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, ...at(7) });
    t.add('finish_line', { slopeIn: 7, slopeOut: 1 });
  },
};

const pegboard: Level = {
  id: 'pegboard',
  name: 'The Pegboard',
  about: 'Three long boards with over 250 pegs, and every third one kicks.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a05',
  place: 'workbench',
  seconds: 23,
  leadChanges: 5,
  lay(t) {
    const board = { length: 150, rows: 13, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, wall: 5, ...wide(18), ...at(7) };
    const bend = { ...wide(18), radius: 24, bank: 15, wall: 5, ...at(3.5) };
    t.add('start_gate', at(6));
    for (const turn of [-180, 180, -180, 180]) {
      t.add('peg_field', board);
      t.add('banked_curve', { ...bend, angle: turn }, green);
    }
    t.add('peg_field', board);
    t.add('finish_line', { slopeIn: 7, slopeOut: 1, ...wide(18) });
  },
};

const spinnerAlley: Level = {
  id: 'spinner-alley',
  name: 'Propeller Alley',
  about: 'Seven spinning bars in a row. Time it right and you sail past; time it wrong and you go for a ride.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a06',
  place: 'workbench',
  seconds: 20,
  leadChanges: 5,
  lay(t) {
    const prop = { length: 46, ...wide(13), ...at(5), wall: 4 };
    const open = { length: 35, ...wide(13), wall: 4 };
    t.add('start_gate', at(6));
    t.add('straight', { ...open, slopeIn: 6, slopeOut: 5, widthIn: 18, taperIn: 25 });
    for (const turn of [-180, 180, 0]) {
      for (let k = 0; k < 4; k++) t.add('spinner', prop);
      t.add('straight', { ...open, ...at(4) });
      if (turn) t.add('banked_curve', { ...wide(13), radius: 24, angle: turn, bank: 15, wall: 4, ...at(3) }, blue);
    }
    t.add('finish_line', { slopeIn: 4, slopeOut: 1, ...wide(13) });
  },
};

const gardenHairpins: Level = {
  id: 'garden-hairpins',
  name: 'Garden Hairpins',
  about: 'Seven tight switchbacks across a garden table, with gravel on the straights.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a07',
  place: 'garden',
  seconds: 35,
  leadChanges: 3,
  lay(t) {
    const path = wide(9);
    t.add('start_gate', at(7));
    t.add('ramp', { length: 60, slopeIn: 7, slopeOut: 4, widthIn: 18, width: 9, widthOut: 9, taperIn: 40 });
    for (let k = 0; k < 7; k++) {
      t.add('straight', { length: 80, ...path, ...at(3.9) }, gravel);
      if (k % 2) t.add('peg_field', { length: 70, rows: 5, rowGap: 6, pegGap: 4.8, pegStart: 16, poweredEvery: 0, ...at(4), width: 15, widthIn: 9, widthOut: 9 });
      else t.add('straight', { length: 70, ...path, ...at(2) });
      if (k < 6) t.add('curve', { ...path, radius: 15, angle: k % 2 ? 180 : -180, ...at(2), wall: 3.2 }, green);
    }
    t.add('finish_line', { slopeIn: 3, slopeOut: 1, widthIn: 9, width: 12, widthOut: 12 });
  },
};

const grandTour: Level = {
  id: 'grand-tour',
  name: 'The Grand Tour',
  about: 'A bit of everything: pegs, gravel, a spiral, two spinners, a bowl and a last dash down a steep drop.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a08',
  place: 'garden',
  seconds: 41,
  leadChanges: 7,
  lay(t) {
    const stones = { ...wide(9), ...at(4) };
    t.add('start_gate', at(7));
    t.add('peg_field', { length: 120, rows: 11, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, ...at(6), widthIn: 18, widthOut: 9 });
    t.add('straight', { length: 140, ...stones }, gravel);
    t.add('banked_curve', { radius: 22, angle: -180, bank: 18, ...at(2.5), ...wide(9) }, blue);
    t.add('spinner', { length: 46, ...at(4), width: 13, widthIn: 9, widthOut: 13 });
    t.add('spinner', { length: 46, ...at(4), width: 13, widthIn: 13 });
    t.add('straight', { length: 110, ...at(2.5) });
    t.add('swirl_funnel', { turn: 1, rim: 22, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 0, slopeOut: 3 }, red);
    t.add('straight', { length: 40, ...at(2.5), widthOut: 9 });
    t.add('curve', { radius: 18, angle: 180, ...at(2.5), ...wide(9) }, green);
    t.add('straight', { length: 200, ...stones }, gravel);
    t.add('banked_curve', { radius: 22, angle: -540, bank: 18, ...at(2.5), ...wide(9) }, blue);
    t.add('straight', { length: 200, ...at(2), widthIn: 9, widthOut: 9 });
    t.add('curve', { radius: 16, angle: 180, ...at(2.5), ...wide(9) }, green);
    t.add('peg_field', { length: 120, rows: 11, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, ...at(6), widthIn: 9, widthOut: 9 });
    t.add('straight', { length: 60, ...stones }, gravel);
    t.add('curve', { radius: 16, angle: -180, ...at(2.5), ...wide(9) }, green);
    t.add('straight', { length: 40, slopeIn: 2.5, slopeOut: 28, widthIn: 9, width: 12, widthOut: 12, wall: 4 }, steel);
    t.add('straight', { length: 40, slopeIn: 28, slopeOut: 5, ...wide(12), wall: 4 }, steel);
    t.add('straight', { length: 100, ...at(3), ...wide(12) });
    t.add('finish_line', { slopeIn: 3, slopeOut: 1, ...wide(12) });
  },
};

/** Easiest first: the fewer lead changes, the easier a race is to call. Players see them in this order, with the long one last. */
export const levels: readonly Level[] = [
  gardenHairpins, deskCorkscrew, bookshelfDrop, kitchenTable, spinnerAlley, pegboard, grandTour, mixingBowls,
  houseRun,
];

const CLEAR_OF_TABLE = 1;

/** Moves a whole track sideways to the middle of the table, and down until its lowest part sits just above it. */
function settle(raw: RawTrack): RawTrack {
  const track = loadTrack(JSON.stringify(raw), loadGameData());
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const reach = (p: V3, side: number): void => [p[0], -p[2], p[1]].forEach((v, k) => {
    lo[k] = Math.min(lo[k]!, (v - (k < 2 ? side : 0)) * 10);
    hi[k] = Math.max(hi[k]!, (v + (k < 2 ? side : 0)) * 10);
  });
  for (const s of track.sections) {
    if (s.kind === 'funnel') reach(s.center, s.rim);
    else for (const r of s.rings) reach(r.c, r.half);
  }
  const by: V3 = [-(lo[0]! + hi[0]!) / 2, -(lo[1]! + hi[1]!) / 2, CLEAR_OF_TABLE - lo[2]!];
  const round = (v: number): number => Math.round(v * 1e5) / 1e5;
  return { ...raw, pieces: raw.pieces.map((p) => ({ ...p, pos: p.pos.map((v, k) => round(v + by[k]!)) as V3 })) };
}

/** What goes in a level's track file. */
export function toFile(level: Level): RawTrack {
  const t = new Turtle(level.start ?? [0, 0, 0], 0);
  level.lay(t);
  const raw = { ...t.toTrack(level.name, level.uuid), about: level.about, place: level.place, test: { typicalSeconds: level.seconds, leadChanges: level.leadChanges } };
  return level.start ? raw : settle(raw);
}
