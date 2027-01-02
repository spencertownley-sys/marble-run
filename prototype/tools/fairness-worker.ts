import { parentPort } from 'node:worker_threads';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Race } from '../src/sim/race.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText } from './node-data.ts';

export interface Job {
  track: string;
  seed: number;
}
/** The winner's place in the marble list, or -1 if nobody finished. */
export type Answer = number;

const data = loadGameData();
const tracks = new Map<string, ReturnType<typeof loadTrack>>();

function run(job: Job): Answer {
  const track = tracks.get(job.track) ?? loadTrack(loadTrackText(job.track), data);
  tracks.set(job.track, track);
  const race = new Race(RAPIER, data, track, { seed: job.seed, racers: data.marbles.map((m) => ({ name: m.name, marble: m.id })), record: false });
  // Only the winner matters here, so stop as soon as somebody is home.
  while (!race.done && race.results()[0]!.seconds === null) race.step();
  const first = race.results()[0]!;
  race.dispose();
  return first.seconds === null ? -1 : first.racer;
}

await RAPIER.init();
parentPort!.on('message', (job: Job) => parentPort!.postMessage(run(job)));
