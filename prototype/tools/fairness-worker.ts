import { parentPort } from 'node:worker_threads';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Bots, computerRacers, type Plan } from '../src/sim/bots.ts';
import { Race } from '../src/sim/race.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText } from './node-data.ts';
import { clockPlan, compare, sweep, winnerOf } from './timing.ts';

export type Job =
  | { kind: 'marbles'; track: string; seed: number }
  | { kind: 'sweep'; track: string; seed: number; slot: number; seconds: number; margin: boolean }
  | { kind: 'final'; track: string; seed: number; clocks: Record<string, number>[]; margin: boolean };
/** [won, margin] for each second or each hand; for marbles, the winner and -1 if nobody finished. */
export type Answer = [number, number][];

const data = loadGameData();
const tracks = new Map<string, ReturnType<typeof loadTrack>>();

function run(job: Job): Answer {
  const track = tracks.get(job.track) ?? loadTrack(loadTrackText(job.track), data);
  tracks.set(job.track, track);
  const pack = (o: { won: boolean; margin: number }): [number, number] => [+o.won, Math.round(o.margin * 1000) / 1000];
  if (job.kind === 'sweep') return sweep(data, track, job.seed, job.slot, job.seconds, job.margin).map(pack);
  if (job.kind === 'final') {
    const plans: Plan[] = [{ habit: 'random' }, { habit: 'reading' }, ...job.clocks.map((c) => clockPlan(job.seed, c))];
    return compare(data, track, job.seed, plans, job.margin).map(pack);
  }
  const racers = computerRacers(data, job.seed);
  const race = new Race(RAPIER, data, track, { seed: job.seed, racers, record: false });
  const bots = new Bots(data, job.seed, racers, track.typicalSeconds);
  while (!race.done && winnerOf(race) < 0) {
    bots.act(race);
    race.step();
  }
  const winner = winnerOf(race);
  race.dispose();
  return [[winner, 0]];
}

parentPort!.on('message', (job: Job) => parentPort!.postMessage(run(job)));
