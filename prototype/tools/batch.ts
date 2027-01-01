/** Runs many races at once on worker threads. Results come back in seed order, whatever order they finish in. */
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { Result } from '../src/sim/race.ts';

export interface RaceSummary {
  seed: number;
  results: Result[];
  leadChanges: number;
  escapes: number;
  seconds: number;
  /** racer, piece, time of entry */
  splits: [number, number, number][];
  trouble: [string, number][];
}

export async function runRaces(trackName: string, seeds: number[], workers = availableParallelism()): Promise<RaceSummary[]> {
  const out = new Map<number, RaceSummary>();
  const jobs = Array.from({ length: Math.min(workers, seeds.length) }, (_, w) => seeds.filter((_s, i) => i % workers === w));
  await Promise.all(
    jobs.map(
      (mine) =>
        new Promise<void>((done, fail) => {
          const worker = new Worker(new URL('./race-worker.ts', import.meta.url), { workerData: { trackName, seeds: mine } });
          worker.on('message', (m: RaceSummary) => out.set(m.seed, m));
          worker.on('error', fail);
          worker.on('exit', (code) => (code === 0 ? done() : fail(new Error(`Race worker stopped with code ${code}`))));
        }),
    ),
  );
  return seeds.map((s) => out.get(s)!);
}

export const median = (values: number[]): number => {
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
};

export interface BatchSummary {
  races: number;
  finishRate: number;
  medianLeadChanges: number;
  racesWith3LeadChanges: number;
  escapes: number;
  resets: number;
  medianWinSeconds: number;
  medianLastSeconds: number;
  medianGapFirstToSecond: number;
}

export function summarize(races: RaceSummary[]): BatchSummary {
  const all = races.flatMap((r) => r.results);
  const times = (r: RaceSummary): number[] => r.results.flatMap((x) => (x.seconds === null ? [] : [x.seconds]));
  const fixed = (v: number): number => Math.round(v * 1000) / 1000;
  return {
    races: races.length,
    finishRate: fixed(all.filter((r) => r.status === 'finished').length / all.length),
    medianLeadChanges: median(races.map((r) => r.leadChanges)),
    racesWith3LeadChanges: fixed(races.filter((r) => r.leadChanges >= 3).length / races.length),
    escapes: races.reduce((n, r) => n + r.escapes, 0),
    resets: races.reduce((n, r) => n + r.trouble.filter(([k]) => k === 'reset').length, 0),
    medianWinSeconds: fixed(median(races.map((r) => times(r)[0] ?? NaN))),
    medianLastSeconds: fixed(median(races.map((r) => times(r).at(-1) ?? NaN))),
    medianGapFirstToSecond: fixed(median(races.map((r) => (times(r)[1] ?? NaN) - (times(r)[0] ?? NaN)))),
  };
}
