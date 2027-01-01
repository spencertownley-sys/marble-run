import { parentPort, workerData } from 'node:worker_threads';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Bots, computerRacers } from '../src/sim/bots.ts';
import { Race } from '../src/sim/race.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText } from './node-data.ts';
import type { RaceSummary } from './batch.ts';

const { trackName, seeds } = workerData as { trackName: string; seeds: number[] };
await RAPIER.init();
const data = loadGameData();
const track = loadTrack(loadTrackText(trackName), data);
const pieceOf = (checkpoint: number): number => track.checkpoints[checkpoint]!.ring.piece;

for (const seed of seeds) {
  // The same computer racers the game uses, boosts and all.
  const racers = computerRacers(data, seed);
  const race = new Race(RAPIER, data, track, { seed, racers, record: false });
  const bots = new Bots(data, seed, racers, track.typicalSeconds);
  while (!race.done) {
    bots.act(race);
    race.step();
  }
  const at = racers.map(() => 0);
  const splits: [number, number, number][] = [];
  const trouble: [string, number][] = [];
  for (const e of race.events) {
    if (e.type === 'checkpoint') {
      at[e.racer] = e.value;
      splits.push([e.racer, pieceOf(e.value), e.t]);
    }
    if (e.type === 'stuck' || e.type === 'reset' || e.type === 'out') {
      trouble.push([e.type === 'reset' && e.value === 2 ? 'escape' : e.type, pieceOf(at[e.racer]!)]);
    }
  }
  const summary: RaceSummary = {
    seed, results: race.results(), leadChanges: race.leadChanges, escapes: race.escapes, seconds: race.time, splits, trouble,
  };
  race.dispose();
  parentPort!.postMessage(summary);
}
