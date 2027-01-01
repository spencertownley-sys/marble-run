import { expect, test } from 'vitest';
import { dcos, dsin } from '../src/sim/dmath.ts';
import { marbleBody } from '../src/sim/marble.ts';
import { data, newRace, slopeTrack, testTrack } from './fixtures.ts';

const one = (marble: string) => [{ name: marble, marble }];
const noLosses = {
  ...data,
  physics: { ...data.physics, airDrag: 0 },
  stats: { ...data.stats, levels: { ...data.stats.levels, rollingResistance: [0, 0, 0, 0, 0] } },
};

function speedAfter(race: ReturnType<typeof newRace>, seconds: number): number {
  const steps = Math.round(seconds * data.physics.stepsPerSecond);
  for (let i = 0; i < steps; i++) race.step();
  return race.speedOf(0);
}

test('home-made sine and cosine match the real ones', () => {
  for (let a = -10; a <= 10; a += 0.01) {
    expect(Math.abs(dsin(a) - Math.sin(a))).toBeLessThan(1e-12);
    expect(Math.abs(dcos(a) - Math.cos(a))).toBeLessThan(1e-12);
  }
});

test('marble bodies come from their four stats, at 10x scale', () => {
  const b = marbleBody({ heft: 5, roll: 3, grip: 2, bounce: 1 }, data);
  expect(b.radius).toBeCloseTo(0.08, 10);
  expect(b.mass).toBeCloseTo(data.stats.levels.massGrams[4]!, 10); // grams at 10x length are 1000x the mass
  expect(b.rollingResistance).toBe(data.stats.levels.rollingResistance[2]);
  expect(b.friction).toBe(data.stats.levels.friction[1]);
  expect(b.restitution).toBe(data.stats.levels.restitution[0]);
});

test.each([5, 10, 15])('on a %i degree slope a rolling marble speeds up at 5/7 g sin(angle)', (deg) => {
  const race = newRace(slopeTrack(deg), 1, { data: noLosses, racers: one('steady') });
  const v1 = speedAfter(race, 0.5);
  const v2 = speedAfter(race, 1.0);
  const expected = (5 / 7) * data.physics.gravity * Math.sin((deg * Math.PI) / 180);
  expect(Math.abs((v2 - v1) / 1.0 / expected - 1)).toBeLessThan(0.02);
});

test('heavy and light marbles roll downhill equally fast without air drag', () => {
  const run = (m: string) => speedAfter(newRace(slopeTrack(10), 1, { data: noLosses, racers: one(m) }), 1.2);
  expect(Math.abs(run('cannonball') / run('skipper') - 1)).toBeLessThan(0.02);
});

test('rolling resistance slows a marble by 5/7 of Crr x g', () => {
  const noDrag = { ...data, physics: { ...data.physics, airDrag: 0 } };
  const at = (d: typeof data) => {
    const race = newRace(slopeTrack(5), 1, { data: d, racers: one('steady') });
    return -speedAfter(race, 0.5) + speedAfter(race, 1);
  };
  expect(Math.abs((at(noLosses) - at(noDrag)) / ((5 / 7) * 0.018 * data.physics.gravity) - 1)).toBeLessThan(0.05);
});

test('a mid-weight marble tops out near 3 m/s real scale on a 30 degree slope', () => {
  const race = newRace(slopeTrack(30, 2900), 1, { racers: one('steady') });
  const top = speedAfter(race, 4.5) / 10;
  expect(top).toBeGreaterThan(2.7);
  expect(top).toBeLessThan(3.1);
});

test('a resting marble on a level track does not jitter or drift', () => {
  const race = newRace(slopeTrack(0), 1);
  for (let i = 0; i < 240; i++) race.step();
  const before = race.positions();
  for (let i = 0; i < 240; i++) race.step();
  const after = race.positions();
  after.forEach((p, i) => p.forEach((v, k) => expect(Math.abs(v - before[i]![k]!)).toBeLessThan(0.002)));
});

test('the same seed gives exactly the same race twice', () => {
  const run = (seed: number) => {
    const race = newRace(testTrack(), seed, { record: true });
    race.runToEnd();
    return { frames: race.recording!.hash(), results: race.results(), events: race.events };
  };
  const a = run(12345);
  expect(run(12345)).toEqual(a);
  expect(run(54321).frames).not.toBe(a.frames);
});
