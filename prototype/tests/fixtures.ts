import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Turtle } from '../src/sim/turtle.ts';
import { loadGameData } from '../tools/node-data.ts';
import { Race, type Racer } from '../src/sim/race.ts';
import type { GameData } from '../src/sim/data.ts';
import { loadTrack, type Track } from '../src/sim/track.ts';

await RAPIER.init();
export { RAPIER };
export const data = loadGameData();

/** All eight starters, one each. */
export const starters: Racer[] = data.marbles.map((m) => ({ name: m.name, marble: m.id }));

export function newRace(track: Track, seed: number, opts: { data?: GameData; racers?: Racer[]; record?: boolean } = {}): Race {
  return new Race(RAPIER, opts.data ?? data, track, {
    seed,
    racers: opts.racers ?? starters,
    record: opts.record ?? false,
  });
}

/** One straight chute at a constant slope. */
export function slopeTrack(degrees: number, lengthCm = 300): Track {
  const t = new Turtle([0, 0, 200], 0);
  t.add('start_gate', { length: 10, slopeIn: degrees, slopeOut: degrees });
  t.add('straight', { length: lengthCm, slopeIn: degrees, slopeOut: degrees, widthIn: 18, width: 18, widthOut: 18 });
  t.add('finish_line', { slopeIn: degrees, slopeOut: degrees, widthIn: 18, width: 18 });
  return loadTrack(JSON.stringify(t.toTrack('Slope rig')), data);
}

/** A short course with a narrowing ramp, a banked turn and a plain turn. */
export function testTrack(): Track {
  const t = new Turtle([0, 0, 60], 0);
  t.add('start_gate', { slopeIn: 8, slopeOut: 8 });
  t.add('ramp', { length: 40, slopeIn: 8, slopeOut: 5, widthIn: 18, taperIn: 25 });
  t.add('banked_curve', { radius: 18, angle: 180, slopeIn: 5, slopeOut: 4 });
  t.add('straight', { length: 40, slopeIn: 4, slopeOut: 5 });
  t.add('curve', { radius: 20, angle: -90, slopeIn: 5, slopeOut: 4 });
  t.add('finish_line', { slopeIn: 4, slopeOut: 1 });
  return loadTrack(JSON.stringify(t.toTrack('Test course')), data);
}
