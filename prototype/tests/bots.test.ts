import { expect, test } from 'vitest';
import { Bots, computerRacers } from '../src/sim/bots.ts';
import { data, newRace, testTrack } from './fixtures.ts';

const track = testTrack();

test('computer racers get two different starter boosts and a habit, all from the seed', () => {
  const a = computerRacers(data, 41);
  expect(a).toEqual(computerRacers(data, 41));
  expect(a).not.toEqual(computerRacers(data, 42));
  for (const r of a) {
    expect(new Set(r.boosts).size).toBe(2);
    expect(['random', 'reading']).toContain(r.habit);
  }
});

test('a clock racer presses at its second, a random racer somewhere in the race, a reader only when it looks good', () => {
  const racers = [
    { name: 'c', marble: 'steady', boosts: ['tailwind'] },
    { name: 'r', marble: 'steady', boosts: ['tailwind'] },
    { name: 'e', marble: 'steady', boosts: ['grip'] },
  ];
  const race = newRace(track, 4, { racers });
  const bots = new Bots(data, 4, [{ habit: 'clock', times: [1.5] }, { habit: 'random' }, { habit: 'reading' }], 6);
  let readyBefore = false;
  while (!race.done) {
    bots.act(race);
    const used = race.boosts(2)[0]!.used;
    if (!used) readyBefore = race.boosts(2)[0]!.ready;
    race.step();
  }
  const used = race.events.filter((e) => e.type === 'boost_used');
  expect(used.find((e) => e.racer === 0)!.t).toBeCloseTo(1.5, 2);
  expect(used.find((e) => e.racer === 1)!.t).toBeLessThan(6);
  expect(used.some((e) => e.racer === 2)).toBe(true);
  expect(readyBefore).toBe(true);
  race.dispose();
});
