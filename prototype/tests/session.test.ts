import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { expect, test } from 'vitest';
import type { Player } from '../src/app/contract.ts';
import { Session } from '../src/app/session.ts';
import { data, slopeTrack } from './fixtures.ts';

const track = slopeTrack(6);
const one = (): Player[] => [{ marble: 0, boosts: ['tailwind', 'grip'] }];
const two = (): Player[] => [...one(), { marble: 3, boosts: ['grip', 'bounce_save'] }];
const start = (players: Player[], seed: number, auto = false): Session => {
  const s = new Session(RAPIER, data, track, players, auto);
  s.load(seed);
  s.drop();
  return s;
};
const play = (s: Session, dt: number, until: (s: Session) => boolean = (x) => x.phase === 'over'): number => {
  let real = 0;
  while (!until(s)) {
    s.advance(dt);
    real += dt;
    if (real > 200) throw new Error(`Still waiting in ${s.phase}`);
  }
  return real;
};
/** A short drop often ends close, so a few tries always find a photo finish. */
const closeSeed = (): number => {
  for (let seed = 1; seed < 60; seed++) {
    const s = start(one(), seed);
    play(s, 1 / 30, (x) => x.phase === 'photo' || x.margin !== null || x.phase === 'over');
    const found = s.phase === 'photo';
    s.race.dispose();
    if (found) return seed;
  }
  throw new Error('No close race');
};
const close = closeSeed();

test('three seconds of countdown, then the race starts from zero', () => {
  const s = start(one(), 1);
  expect([s.phase, s.countdown]).toEqual(['countdown', 3]);
  const real = play(s, 1 / 60, (x) => x.phase === 'racing');
  expect(real).toBeCloseTo(3, 1);
  expect(s.race.time).toBe(0);
  s.race.dispose();
});

test('frame rate and slow motion never change a race', () => {
  const results = [1 / 144, 1 / 60, 1 / 21].map((dt) => {
    const s = start(one(), close);
    play(s, dt);
    const r = s.race.results();
    s.race.dispose();
    return r;
  });
  expect(results[1]).toEqual(results[0]);
  expect(results[2]).toEqual(results[0]);
});

test('each person presses only their own marble, and only once the race is on', () => {
  const s = start(two(), 2);
  expect(s.press(0, 0)).toBe(false);
  play(s, 1 / 60, (x) => x.phase === 'racing');
  s.advance(0.3);
  expect(s.press(1, 0)).toBe(true);
  expect(s.press(1, 0)).toBe(false);
  expect(s.press(2, 0)).toBe(false);
  expect(s.race.boosts(3)[0]).toMatchObject({ id: 'grip', used: true });
  expect(s.race.boosts(0)[0]!.used).toBe(false);
  play(s, 1 / 30);
  expect(s.notes(1)[0]!.at).toBeGreaterThan(0);
  expect(s.notes(1)[1]).toEqual({ boost: 'bounce_save', at: null, wasted: false });
  s.race.dispose();
});

test('a close finish slows down, shows the true gap, then lets everyone else finish', () => {
  const s = start(one(), close);
  play(s, 1 / 60, (x) => x.phase === 'photo');
  const before = s.seconds;
  expect(s.margin).toBeNull();
  s.advance(0.5);
  expect(s.seconds - before).toBeLessThan(0.1);
  const named = s.photo;
  play(s, 1 / 60, (x) => x.photoMargin !== null);
  const [first, second] = s.race.results();
  expect(named).toEqual([first!.racer, second!.racer]);
  expect(s.photoMargin).toBeCloseTo(second!.seconds! - first!.seconds!, 9);
  expect(s.photoMargin!).toBeLessThanOrEqual(data.rules.photoFinishSeconds);
  play(s, 1 / 60);
  expect(s.race.results().every((r) => r.status !== 'racing')).toBe(true);
  s.race.dispose();
});

test('a photo finish can be skipped after one second', () => {
  const s = start(one(), close);
  play(s, 1 / 60, (x) => x.phase === 'photo');
  s.skipPhoto();
  expect(s.phase).toBe('photo');
  for (let i = 0; i < 62; i++) s.advance(1 / 60);
  s.skipPhoto();
  expect(s.phase).toBe('racing');
  play(s, 1 / 60);
  s.race.dispose();
});

test('racing again with a new seed draws a new race', () => {
  const s = start(one(), 1);
  const lanes = s.race.gateOrder;
  play(s, 1 / 30);
  s.drop(2);
  expect(s.phase).toBe('countdown');
  expect(s.race.gateOrder).not.toEqual(lanes);
  s.race.dispose();
});

test('a boost that did nothing says so on its button, and buttons go once a marble is home', () => {
  const s = start(one(), 2);
  expect(s.buttons(0)!.map((b) => b.ready)).toEqual([false, false]);
  play(s, 1 / 60, (x) => x.phase === 'racing');
  s.advance(0.3);
  s.press(0, 1); // Grip on a straight
  const grip = () => s.buttons(0)?.[1];
  play(s, 1 / 60, () => !grip() || !grip()!.active);
  expect(grip()).toMatchObject({ used: true, active: false, wasted: true });
  play(s, 1 / 30);
  expect(s.buttons(0)).toBeNull();
  s.race.dispose();
});

test('a boost still running when the last marble finishes is judged like any other', () => {
  const s = start(one(), 2);
  // Hold Grip back until this marble is about to finish last of all, where a straight gives it nothing to do.
  play(s, 1 / 60, (x) => x.phase === 'racing');
  while (s.race.results().filter((r) => r.status === 'racing').length > 1) s.advance(1 / 240);
  const last = s.race.results().find((r) => r.status === 'racing')!.racer;
  s.players[0]!.marble = last;
  s.race.slots(last).forEach((slot) => Object.assign(slot, { id: 'grip', used: true, left: 1, did: 0 }));
  s.players[0]!.boosts = ['grip', 'grip'];
  play(s, 1 / 60);
  expect(s.race.slots(last)[0]!.left).toBeGreaterThan(0);
  expect(s.notes(0).map((n) => n.wasted)).toEqual([true, true]);
  s.race.dispose();
});

test('looking ahead stops once second place is too far back for a photo finish', () => {
  // The copy runs in one frame, so a long look is a visible hitch.
  let longest = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = start(one(), seed);
    play(s, 1 / 60, (x) => x.margin !== null || x.phase === 'over');
    longest = Math.max(longest, s.lookedFor);
    s.race.dispose();
  }
  expect(longest).toBeGreaterThan(0);
  expect(longest).toBeLessThan(0.8);
});
