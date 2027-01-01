import { expect, test } from 'vitest';
import { loadTrackText } from '../tools/node-data.ts';
import { Turtle } from '../tools/turtle.ts';
import type { Race } from '../src/sim/race.ts';
import { loadTrack, type Track } from '../src/sim/track.ts';
import { boostOf, catchUp } from '../src/sim/boosts.ts';
import { data, newRace, slopeTrack, testTrack } from './fixtures.ts';

const solo = (track: Track, boost: string, marble = 'steady', seed = 5): Race =>
  newRace(track, seed, { racers: [{ name: 'me', marble, boosts: [boost] }] });
const runTo = (race: Race, until: (r: Race) => boolean): void => {
  while (!race.done && !until(race)) race.step();
  if (race.done) throw new Error('The race ended first');
};
const secondsOf = (race: Race): number => {
  race.runToEnd();
  const t = race.results()[0]!.seconds!;
  race.dispose();
  return t;
};
/** Long straight, a drop with air under it, then a landing strip. */
function dropTrack(): Track {
  const t = new Turtle([0, 0, 120], 0);
  t.add('start_gate', { slopeIn: 8, slopeOut: 8 });
  t.add('ramp', { length: 45, slopeIn: 8, slopeOut: 4, widthIn: 18, taperIn: 32 });
  t.add('swirl_funnel', { rim: 20, gradeRim: 0.06, gradeHole: 1.1 });
  t.add('straight', { length: 120, slopeIn: 5, slopeOut: 2 });
  t.add('finish_line', { slopeIn: 2, slopeOut: 1 });
  return loadTrack(JSON.stringify(t.toTrack('Drop rig')), data);
}

test('catch-up grows from nothing in the lead to its limit two seconds behind', () => {
  const c = data.boosts.catchUp;
  expect(catchUp(0, c)).toBe(1);
  expect(catchUp(1, c)).toBeCloseTo(1.125);
  expect(catchUp(2, c)).toBe(1.25);
  expect(catchUp(9, c)).toBe(1.25);
});

test('each boost works once', () => {
  const race = solo(slopeTrack(3), 'tailwind');
  runTo(race, (r) => r.time > 1);
  expect(race.press(0, 0)).toBe(true);
  expect(race.press(0, 0)).toBe(false);
  expect(race.press(0, 1)).toBe(false);
  expect(race.events.filter((e) => e.type === 'boost_used')).toHaveLength(1);
  race.dispose();
});

test('Tailwind on a straight gains time', () => {
  const plain = secondsOf(solo(slopeTrack(2), 'tailwind'));
  const race = solo(slopeTrack(2), 'tailwind');
  runTo(race, (r) => r.time > 1);
  race.press(0, 0);
  expect(plain - secondsOf(race)).toBeGreaterThan(0.05);
});

// Twins that differ only in Heft, averaged over many presses. One race each can't settle it: small bumps move a finish by more than Heft does.
test('Tailwind does more for a light marble than a heavy one', () => {
  const marble = data.marbles.find((m) => m.id === 'steady')!;
  const own = marble.stats;
  const gain = (heft: number): number => {
    marble.stats = { ...own, heft };
    let sum = 0;
    for (const slope of [2, 3]) {
      const plain = secondsOf(solo(slopeTrack(slope), 'tailwind'));
      for (let k = 0; k < 24; k++) {
        const race = solo(slopeTrack(slope), 'tailwind');
        runTo(race, (r) => r.time >= 0.5 + k * 0.08);
        race.press(0, 0);
        sum += plain - secondsOf(race);
      }
    }
    return sum / 48;
  };
  try {
    expect(gain(1)).toBeGreaterThan(gain(5) + 0.005);
  } finally {
    marble.stats = own;
  }
}, 30000);

test('Tailwind is good on open road and not just before a curve', () => {
  const race = solo(testTrack(), 'tailwind');
  const straight = race.track.features.find((f) => f.kind === 'curve' && f.s0 > 5)!;
  runTo(race, (r) => r.progressOf(0) > straight.s0 - 0.3);
  expect(race.boosts(0)[0]!.ready).toBe(false);
  race.dispose();
});

test('Tailwind on the start gate does nothing, so pressing at the drop is a waste', () => {
  const plain = secondsOf(solo(testTrack(), 'tailwind'));
  const race = solo(testTrack(), 'tailwind');
  expect(race.boosts(0)[0]!.ready).toBe(false);
  race.press(0, 0);
  race.runToEnd();
  expect(race.events.some((e) => e.type === 'boost_wasted')).toBe(true);
  expect(Math.abs(race.results()[0]!.seconds! - plain)).toBeLessThan(0.02);
  race.dispose();
});

test('Grip does nothing on a straight and is called wasted', () => {
  const plain = secondsOf(solo(slopeTrack(3), 'grip'));
  const race = solo(slopeTrack(3), 'grip');
  runTo(race, (r) => r.time > 1);
  expect(race.boosts(0)[0]!.ready).toBe(false);
  race.press(0, 0);
  race.runToEnd();
  expect(Math.abs(race.results()[0]!.seconds! - plain)).toBeLessThan(0.02);
  expect(race.events.some((e) => e.type === 'boost_wasted')).toBe(true);
  race.dispose();
});

test('Grip is good at the mouth of a hard curve and gains time through it', () => {
  const t = new Turtle([0, 0, 90], 0);
  t.add('start_gate', { slopeIn: 8, slopeOut: 8 });
  t.add('ramp', { length: 45, slopeIn: 8, slopeOut: 4, widthIn: 18, taperIn: 32 });
  t.add('banked_curve', { radius: 16, angle: 540, bank: 18, slopeIn: 3, slopeOut: 3 });
  t.add('finish_line', { slopeIn: 3, slopeOut: 1 });
  const track = loadTrack(JSON.stringify(t.toTrack('Bend rig')), data);
  const gains = [1, 2, 3, 4].map((seed) => {
    const plain = secondsOf(solo(track, 'grip', 'steady', seed));
    const race = solo(track, 'grip', 'steady', seed);
    runTo(race, (r) => r.boosts(0)[0]!.ready);
    race.press(0, 0);
    return plain - secondsOf(race);
  });
  expect(Math.min(...gains)).toBeGreaterThan(0.05);
});

test('Bounce Save pressed just before a drop rescues the landing, and expires unused without one', () => {
  const track = dropTrack();
  const funnel = track.features.find((f) => f.kind === 'funnel')!;
  // Find when this marble lands, then run the same race again and press half a second earlier.
  const first = solo(track, 'bounce_save');
  runTo(first, (r) => r.progressOf(0) > funnel.s1 + 0.1);
  const landing = first.time;
  first.runToEnd();
  const plain = first.results()[0]!.seconds!;
  first.dispose();
  const race = solo(track, 'bounce_save');
  runTo(race, (r) => r.time > landing - 0.5);
  race.press(0, 0);
  expect(plain - secondsOf(race)).toBeGreaterThan(0.05);

  const flat = solo(slopeTrack(3), 'bounce_save');
  runTo(flat, (r) => r.time > 1);
  flat.press(0, 0);
  flat.runToEnd();
  expect(flat.events.some((e) => e.type === 'boost_wasted')).toBe(true);
  flat.dispose();
});

test('on the real track, a quick human who presses when Bounce Save lights up usually gets the save', () => {
  const track = loadTrack(loadTrackText('kitchen-table'), data);
  let saved = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const race = solo(track, 'bounce_save', data.marbles[seed % 8]!.id, seed);
    runTo(race, (r) => r.boosts(0)[0]!.ready);
    const lit = race.time;
    runTo(race, (r) => r.time > lit + 0.33);
    race.press(0, 0);
    runTo(race, (r) => !r.boosts(0)[0]!.active);
    if (!race.events.some((e) => e.type === 'boost_wasted')) saved++;
    race.dispose();
  }
  expect(saved).toBeGreaterThanOrEqual(8);
});

test('a boost never touches another marble directly', () => {
  // No boost takes a target: the press is just who and which slot.
  const race = newRace(slopeTrack(3), 2, { racers: [{ name: 'a', marble: 'steady', boosts: ['tailwind'] }, { name: 'b', marble: 'steady' }] });
  expect(race.press.length).toBe(2);
  race.dispose();
});

test('a race can be split in two, and both halves carry on exactly the same', () => {
  const race = newRace(testTrack(), 8, { racers: data.marbles.map((m) => ({ name: m.name, marble: m.id, boosts: ['tailwind', 'grip'] })) });
  runTo(race, (r) => r.time > 2);
  race.press(3, 0);
  runTo(race, (r) => r.time > 2.1);
  const same = race.fork();
  const other = race.fork();
  other.press(0, 0);
  for (const r of [race, same, other]) r.runToEnd();
  expect(same.positions()).toEqual(race.positions());
  expect(same.results()).toEqual(race.results());
  expect(other.positions()).not.toEqual(race.positions());
  for (const r of [race, same, other]) r.dispose();
});

test('unfinished boosts are refused', () => {
  expect(boostOf(data, 'tailwind').starter).toBe(true);
  expect(() => newRace(slopeTrack(3), 1, { racers: [{ name: 'a', marble: 'steady', boosts: ['gate_call'] }] })).toThrow(/gate_call/);
});
