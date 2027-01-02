import { expect, test } from 'vitest';
import { Turtle } from '../src/sim/turtle.ts';
import { loadTrack } from '../src/sim/track.ts';
import { data, newRace } from './fixtures.ts';

/** A chute that runs uphill at the end, so nobody can ever finish. */
function valley() {
  const t = new Turtle([0, 0, 60], 0);
  t.add('start_gate', {});
  t.add('ramp', { length: 30, slopeIn: 8, slopeOut: -8, widthIn: 18, width: 18, widthOut: 18 });
  t.add('straight', { length: 60, slopeIn: -8, slopeOut: -18, widthIn: 18, width: 18, widthOut: 18 });
  t.add('finish_line', { slopeIn: -18, slopeOut: -18, widthIn: 18 });
  return loadTrack(JSON.stringify(t.toTrack('Valley')), data);
}

test('a stuck marble gets two nudges, then goes back, and is out on the third return', () => {
  const race = newRace(valley(), 7, { racers: [{ name: 'a', marble: 'steady' }] });
  race.runToEnd();
  const kinds = race.events.filter((e) => ['stuck', 'reset', 'out'].includes(e.type)).map((e) => e.type);
  expect(kinds).toEqual(['stuck', 'stuck', 'reset', 'stuck', 'stuck', 'reset', 'stuck', 'stuck', 'out']);
  expect(race.results()[0]!.status).toBe('out');
  const first = race.events.find((e) => e.type === 'stuck')!;
  expect(first.t).toBeGreaterThan(data.rules.stuckSeconds);
});

test('finish times fall between physics steps, and order follows time', () => {
  const t = new Turtle([0, 0, 60], 0);
  t.add('start_gate', {});
  t.add('ramp', { length: 60, slopeIn: 8, slopeOut: 3, widthIn: 18, width: 18, widthOut: 18 });
  t.add('finish_line', { widthIn: 18 });
  const race = newRace(loadTrack(JSON.stringify(t.toTrack('Dash')), data), 3);
  race.runToEnd();
  const times = race.results().map((r) => r.seconds!);
  expect(times).toHaveLength(8);
  expect([...times].sort((a, b) => a - b)).toEqual(times);
  expect(times.some((s) => Math.abs(s * 240 - Math.round(s * 240)) > 0.01)).toBe(true);
});
