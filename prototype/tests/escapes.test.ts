import { expect, test } from 'vitest';
import { newRace, testTrack } from './fixtures.ts';

test('no marble escapes the test track in 100 races', () => {
  const track = testTrack();
  let escapes = 0;
  let finished = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const race = newRace(track, seed);
    race.runToEnd();
    escapes += race.escapes;
    finished += race.results().filter((r) => r.status === 'finished').length;
    race.dispose();
  }
  expect(escapes).toBe(0);
  expect(finished).toBe(800);
});
