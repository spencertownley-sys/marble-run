import { expect, test } from 'vitest';
import { Turtle } from '../src/sim/turtle.ts';
import { loadTrack } from '../src/sim/track.ts';
import { Race } from '../src/sim/race.ts';
import { data, newRace, RAPIER, starters } from './fixtures.ts';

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

test('a marble sent back beyond a hairpin goes to its own checkpoint, not one it can only see from the first lane', () => {
  const t = new Turtle([0, 0, 60], 0);
  t.add('start_gate', { slopeIn: 6, slopeOut: 6 }).add('straight', { length: 120, slopeIn: 5, slopeOut: 5, widthIn: 18 });
  for (const angle of [180, -180]) t.add('curve', { radius: 12, angle, slopeIn: 5, slopeOut: 5 }).add('straight', { length: 120, slopeIn: 5, slopeOut: 5 });
  const track = loadTrack(JSON.stringify(t.add('finish_line', { slopeIn: 5, slopeOut: 1 }).toTrack('Switchback')), data);
  for (const c of track.checkpoints.slice(1)) {
    const race = new Race(RAPIER, data, track, { seed: 1, racers: starters, record: false, from: c.ring.piece });
    for (let k = 0; k < 24; k++) race.step();
    expect(race.escapes, `piece ${c.ring.piece}`).toBe(0);
    starters.forEach((_, i) => expect(race.progressOf(i), `piece ${c.ring.piece}`).toBeGreaterThan(c.s - 0.3));
    race.dispose();
  }
});
