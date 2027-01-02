/** The long one: from the upstairs landing, down the stairs and along the hall, to the fridge in the kitchen. */
import type { Level } from './levels.ts';

const red = { material: 'plastic', color: '#c4342b' };
const blue = { material: 'plastic', color: '#1e5aa8' };
/** The spiral is see-through, so it is pale enough to show every marble's color. */
const ice = { material: 'plastic', color: '#cfe6f2' };
const green = { material: 'plastic', color: '#22784a' };
const carpet = { material: 'gravel', color: '#8a4038' };
const steel = { material: 'metal', color: '#8b939c' };

const at = (slope: number): { slopeIn: number; slopeOut: number } => ({ slopeIn: slope, slopeOut: slope });
const wide = (width: number): { widthIn: number; width: number; widthOut: number } => ({ widthIn: width, width, widthOut: width });

/** Centimeters, and the same numbers as the furniture in data/places/house.json. */
const STEP = 30;

export const houseRun: Level = {
  id: 'house-run',
  name: 'Through the House',
  about: 'Down the stairs, along the hall and across the kitchen to the fridge. It is a long way, so never count anyone out.',
  uuid: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a09',
  place: 'house',
  seconds: 74,
  leadChanges: 11,
  start: [-245, -100, 319],
  lay(t) {
    const lane = wide(9);
    // The landing: pegs on the blanket chest, then twice across the floor.
    t.add('start_gate', at(7));
    t.add('peg_field', { length: 110, rows: 20, rowGap: 4.4, pegGap: 4, poweredEvery: 4, pegStart: 11, ...at(6), widthIn: 18, widthOut: 9 });
    t.add('banked_curve', { ...lane, radius: 35, angle: 180, bank: 18, ...at(2.2) }, blue);
    t.add('straight', { ...lane, length: 100, ...at(3.3) }, carpet);
    t.add('banked_curve', { ...lane, radius: 26, angle: -180, bank: 18, ...at(2.2) }, blue);
    t.add('peg_field', { length: 100, rows: 9, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, ...at(4), width: 14, widthIn: 9, widthOut: 9 });
    t.add('straight', { ...lane, length: 121, ...at(3) });
    // The stairs: across two steps, straight down three into a bowl, and across two more.
    const bend = { ...lane, radius: STEP / 2, wall: 4, ...at(2.5) };
    const pegs = { rows: 3, rowGap: 9, pegGap: 4.6, poweredEvery: 0, width: 13, taperIn: 12, taperOut: 12 };
    const step = (slope: number, length = 60): void => {
      t.add('peg_field', { ...pegs, length: length / 2, pegStart: 8, slopeIn: 2.5, slopeOut: slope, widthIn: 9, widthOut: 13 });
      t.add('peg_field', { ...pegs, length: length / 2, pegStart: 5, slopeIn: slope, slopeOut: 2.5, widthIn: 13, widthOut: 9 });
    };
    const slide = (middle: number): void => {
      const steep = { ...lane, wall: 4 };
      t.add('ramp', { ...steep, length: 30, slopeIn: 2.5, slopeOut: 36 }, steel);
      t.add('straight', { ...steep, length: middle, ...at(36) }, steel);
      t.add('ramp', { ...steep, length: 30, slopeIn: 36, slopeOut: 2.5 }, steel);
    };
    const bowl = { gradeRim: 0.06, gradeHole: 1.1 };
    t.add('curve', { ...bend, angle: 90 }, green);
    step(26);
    t.add('curve', { ...bend, angle: -180 }, green);
    step(26);
    t.add('curve', { ...bend, angle: 90 }, green);
    slide(28);
    t.add('swirl_funnel', { ...bowl, turn: 1, rim: 16, exitTurn: 90, slopeOut: 3, widthIn: 9, widthOut: 9, wall: 6 }, red);
    step(20, 52);
    t.add('curve', { ...bend, angle: -180 }, green);
    step(26);
    t.add('straight', { ...lane, length: 39, ...at(2.5) });
    // The hall: a slide beside the stairs, then along the bookcase to the kitchen door.
    t.add('banked_curve', { ...lane, radius: 27, angle: 90, bank: 18, ...at(2.5) }, blue);
    slide(8);
    t.add('straight', { ...lane, length: 30, ...at(2.5) });
    const sweeper = { length: 46, ...at(2.5), width: 13 };
    t.add('spinner', { ...sweeper, widthIn: 9, widthOut: 13 });
    t.add('straight', { length: 100, ...at(2.3), width: 9, widthIn: 13 });
    // The kitchen door, the counter, and the sink.
    t.add('curve', { ...lane, radius: 60, angle: 45, ...at(2.3) });
    t.add('straight', { ...lane, length: 99, ...at(2.3) });
    t.add('curve', { ...lane, radius: 60, angle: -45, ...at(2.3) });
    t.add('peg_field', { length: 100, rows: 9, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, ...at(3), width: 14, widthIn: 9 });
    t.add('swirl_funnel', { ...bowl, turn: 1, rim: 20, exitTurn: -90, slopeOut: 3 }, red);
    // Over to the table and back along it through the pegs.
    t.add('straight', { length: 70, ...at(2.5), widthOut: 9 });
    t.add('banked_curve', { ...lane, radius: 30, angle: -90, bank: 18, ...at(2.2) }, blue);
    t.add('peg_field', { length: 120, rows: 11, rowGap: 9, pegGap: 4.6, poweredEvery: 1, pegStart: 16, ...at(5), widthIn: 9, widthOut: 9 });
    t.add('straight', { ...lane, length: 15, ...at(2.5) });
    // Down round the stool, and along the floor.
    t.add('banked_curve', { ...lane, radius: 28, angle: 540, bank: 18, ...at(2) }, ice);
    slide(4);
    t.add('straight', { length: 50, ...at(2.5), widthIn: 9 });
    t.add('swirl_funnel', { ...bowl, turn: -1, rim: 22, gradeRim: 0.04, exitTurn: 0, slopeOut: 3 }, red);
    t.add('spinner', sweeper);
    t.add('peg_field', { length: 160, rows: 30, rowGap: 4.4, pegGap: 4, poweredEvery: 4, pegStart: 11, ...at(4.5) });
    t.add('finish_line', { slopeIn: 4.5, slopeOut: 1 });
  },
};
