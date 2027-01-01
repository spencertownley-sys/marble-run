/**
 * npm run fairness             the full test from Game Design section 5. Only this counts as a pass.
 * npm run fairness -- --quick  a rough look in a few minutes, for everyday checks.
 * npm run fairness -- --time   measures this computer and says how long the full test will take.
 * Add --only=marbles or --only=timing to run half of it.
 *
 * Finished races are saved as it goes, so a stopped run picks up where it left off. They are thrown away
 * the moment any rule, number or track changes.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { PLAYABLE } from '../src/sim/boosts.ts';
import { loadTrack } from '../src/sim/track.ts';
import type { Answer, Job } from './fairness-worker.ts';
import { dataDir, loadGameData, loadTrackText } from './node-data.ts';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const limits = JSON.parse(readFileSync(resolve(dataDir, 'fairness.json'), 'utf8')) as {
  marbleWinPercent: { min: number; max: number };
  clockOverRandomMaxPoints: number;
  readingOverRandomPoints: { min: number; max: number };
} & Record<'full' | 'quick', { marbleRaces: number; runsPerSecond: number; finalRaces: number; clockFinalists: number }>;
const size = quick ? limits.quick : limits.full;
const trackName = 'kitchen-table';
const data = loadGameData();
const track = loadTrack(loadTrackText(trackName), data);
const LAST_SECOND = Math.ceil(track.typicalSeconds);
/** Each marble with each pair of boosts: every batch is a whole number of these. */
const ROUND = 24;
const rounded = (n: number): number => Math.ceil(n / ROUND) * ROUND;

// ---- saved races

function fingerprint(): string {
  const h = createHash('sha256');
  const sim = resolve(import.meta.dirname, '../src/sim');
  for (const f of readdirSync(sim).sort()) h.update(f).update(readFileSync(resolve(sim, f)));
  for (const f of ['timing.ts', 'fairness-worker.ts']) h.update(readFileSync(resolve(import.meta.dirname, f)));
  for (const f of readdirSync(dataDir).filter((n) => n.endsWith('.json') && n !== 'fairness.json').sort()) h.update(f).update(readFileSync(resolve(dataDir, f)));
  h.update(loadTrackText(trackName)).update(readFileSync(resolve(import.meta.dirname, '../package-lock.json')));
  return h.digest('hex').slice(0, 16);
}
const saveDir = resolve(import.meta.dirname, '../.fairness');
mkdirSync(saveDir, { recursive: true });
const version = fingerprint();
const saveFile = resolve(saveDir, `${version}.jsonl`);
const saved = new Map<string, Answer>();
if (existsSync(saveFile)) {
  for (const line of readFileSync(saveFile, 'utf8').split('\n')) {
    try {
      const [key, answer] = JSON.parse(line) as [string, Answer];
      saved.set(key, answer);
    } catch { /* a line cut off when a run was stopped */ }
  }
}

// ---- running

const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL('./fairness-worker.ts', import.meta.url)));

async function runAll(name: string, jobs: Job[], save = true): Promise<Answer[]> {
  const out: Answer[] = [];
  const todo: number[] = [];
  jobs.forEach((job, i) => {
    const hit = save ? saved.get(JSON.stringify(job)) : undefined;
    if (hit) out[i] = hit;
    else todo.push(i);
  });
  const t0 = performance.now();
  let done = 0;
  let told = t0;
  let next = 0;
  await Promise.all(workers.map((w) => new Promise<void>((finish, fail) => {
    let current = -1;
    const more = (): void => {
      if (next >= todo.length) {
        w.off('error', fail);
        w.off('message', take);
        finish();
        return;
      }
      current = todo[next++]!;
      w.postMessage(jobs[current]);
    };
    const take = (answer: Answer): void => {
      out[current] = answer;
      if (save) appendFileSync(saveFile, `${JSON.stringify([JSON.stringify(jobs[current]), answer])}\n`);
      done++;
      const now = performance.now();
      if (now - told > 60_000) {
        told = now;
        console.log(`  ${name}: ${jobs.length - todo.length + done} of ${jobs.length}, about ${(((now - t0) / done) * (todo.length - done) / 60_000).toFixed(0)} min left`);
      }
      more();
    };
    w.on('error', fail);
    w.on('message', take);
    more();
  })));
  return out;
}

const seeds = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + i);
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
/** Plus or minus this much is luck, two times in three. */
const wobble = (a: number[]): number => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)) / a.length);
};
const pct = (v: number): string => (100 * v).toFixed(1);
const checks: { check: string; result: string; limit: string; pass: boolean }[] = [];

// ---- the marble test

async function marbleTest(): Promise<void> {
  const count = rounded(size.marbleRaces);
  const wins = (await runAll('Marble test', seeds(ROUND, count).map((seed) => ({ kind: 'marbles', track: trackName, seed })))).map((a) => a[0]![0]);
  const { min, max } = limits.marbleWinPercent;
  console.log(`\nMARBLE TEST: ${count} races on ${track.name}, computer racers with boosts`);
  const rows = data.marbles.map((m, i) => {
    const mine = wins.map((w) => +(w === i));
    const share = 100 * mean(mine);
    return { marble: m.name, 'win %': share.toFixed(1), 'plus or minus': (100 * wobble(mine)).toFixed(1), limit: `${min} to ${max}`, pass: share >= min && share <= max };
  });
  console.table(rows);
  const shares = rows.map((r) => Number(r['win %']));
  checks.push({ check: 'Every marble wins its share', result: `${Math.min(...shares)}% to ${Math.max(...shares)}%`, limit: `${min}% to ${max}%`, pass: rows.every((r) => r.pass) });
}

// ---- the boost-timing test

async function timingTest(): Promise<void> {
  // Each race is swept twice, once for each boost it carries, while the other boost keeps its random second.
  const sweepSeeds = seeds(1_000_008, rounded(size.runsPerSecond / 2));
  const margin = quick;
  const jobs: Job[] = sweepSeeds.flatMap((seed) => [0, 1].map((slot): Job => ({ kind: 'sweep', track: trackName, seed, slot, seconds: LAST_SECOND, margin })));
  const answers = await runAll('Every second', jobs);
  const pairs = PLAYABLE.flatMap((a, i) => PLAYABLE.slice(i + 1).map((b) => [a, b]));
  const best: Record<string, number[]> = {};
  console.log(`\nBOOST-TIMING TEST, part 1: one boost always pressed at the same second, every second from 0 to ${LAST_SECOND}`);
  const table: Record<string, Record<string, string>> = {};
  for (const boost of PLAYABLE) {
    const mine = jobs.flatMap((j, i) => (j.kind === 'sweep' && pairs[Math.floor(j.seed / 8) % pairs.length]![j.slot] === boost ? [answers[i]!] : []));
    const score = (t: number): number => (quick ? mean(mine.map((a) => soft(a[t]!))) : mean(mine.map((a) => a[t]![0])));
    const ranked = seeds(0, LAST_SECOND + 1).sort((a, b) => score(b) - score(a));
    best[boost] = ranked;
    const overall = mean(ranked.map(score));
    table[boost] = {
      'runs per second': String(mine.length), 'average second': `${pct(overall)}%`,
      'best seconds': ranked.slice(0, 3).map((t) => `${t} s (${pct(score(t))}%)`).join(', '), 'worst second': `${ranked.at(-1)} s (${pct(score(ranked.at(-1)!))}%)`,
    };
    if (args.includes('--map')) console.log(boost, seeds(0, LAST_SECOND + 1).map((t) => `${t}:${pct(score(t))}`).join(' '));
  }
  console.table(table);

  // The best clock racer knows the best second for each boost it carries. The next two know the next best.
  const clocks = seeds(0, size.clockFinalists).map((k) => Object.fromEntries(PLAYABLE.map((b) => [b, best[b]![k]!])));
  const finalSeeds = seeds(2_000_016, rounded(size.finalRaces));
  const finals = await runAll('Fresh races', finalSeeds.map((seed): Job => ({ kind: 'final', track: trackName, seed, clocks, margin })));
  const names = ['Random', 'Reading', ...clocks.map((c) => `Clock: ${PLAYABLE.map((b) => `${b} ${c[b]}`).join(', ')}`)];
  const value = (a: Answer, h: number): number => (quick ? soft(a[h]!) : a[h]![0]);
  console.log(`\nBOOST-TIMING TEST, part 2: ${finalSeeds.length} fresh races each, the same races for every racer${quick ? ' (estimated from finishing gaps)' : ''}`);
  const rows = names.map((name, h) => {
    const gain = finals.map((a) => value(a, h) - value(a, 0));
    return { racer: name, 'win %': pct(mean(finals.map((a) => value(a, h)))), 'points over random': h ? (100 * mean(gain)).toFixed(1) : '', 'plus or minus': h ? (100 * wobble(gain)).toFixed(1) : '' };
  });
  console.table(rows);
  if (quick) {
    console.log('Points over random, by pair of boosts');
    console.table(Object.fromEntries(pairs.map((p, k) => [p.join(' + '), Object.fromEntries(names.slice(1).map((n, h) => [n.slice(0, 8), (100 * mean(finals.filter((_, i) => Math.floor(finalSeeds[i]! / 8) % pairs.length === k).map((a) => value(a, h + 1) - value(a, 0)))).toFixed(1)]))])));
  }
  const over = (h: number): number => 100 * mean(finals.map((a) => value(a, h) - value(a, 0)));
  const clock = Math.max(...clocks.map((_, k) => over(k + 2)));
  const reading = over(1);
  const r = limits.readingOverRandomPoints;
  checks.push({ check: "Timing can't be memorized: best clock over random", result: `${clock.toFixed(1)} points`, limit: `${limits.clockOverRandomMaxPoints} or less`, pass: clock <= limits.clockOverRandomMaxPoints });
  checks.push({ check: 'Paying attention pays off: reading over random', result: `${reading.toFixed(1)} points`, limit: `${r.min} to ${r.max}`, pass: reading >= r.min && reading <= r.max });
}

/** A win counted smoothly from the finishing gap, which needs far fewer races to settle. For quick looks only. */
function soft([, margin]: [number, number]): number {
  return 1 / (1 + Math.exp(-margin / 0.25));
}

async function timeIt(): Promise<void> {
  const clocks = [{ tailwind: 20, grip: 7, bounce_save: 15 }, { tailwind: 21, grip: 8, bounce_save: 16 }, { tailwind: 22, grip: 24, bounce_save: 14 }];
  const clock = async (jobs: Job[]): Promise<number> => {
    const t0 = performance.now();
    await runAll('Timing', jobs, false);
    return (performance.now() - t0) / 1000 / jobs.length;
  };
  const marble = await clock(seeds(ROUND, 96).map((seed) => ({ kind: 'marbles', track: trackName, seed })));
  const sweepEach = await clock(seeds(1_000_008, ROUND).flatMap((seed, i): Job[] => [{ kind: 'sweep', track: trackName, seed, slot: i % 2, seconds: LAST_SECOND, margin: false }]));
  const finalEach = await clock(seeds(2_000_016, 48).map((seed) => ({ kind: 'final', track: trackName, seed, clocks, margin: false })));
  const f = limits.full;
  const parts = [marble * rounded(f.marbleRaces), sweepEach * 2 * rounded(f.runsPerSecond / 2), finalEach * rounded(f.finalRaces)];
  const races = rounded(f.marbleRaces) + 2 * rounded(f.runsPerSecond / 2) * (LAST_SECOND + 1) + rounded(f.finalRaces) * 5;
  const total = parts.reduce((a, b) => a + b, 0);
  console.log(`${(1 / marble).toFixed(1)} whole races a second on ${workers.length} threads.`);
  console.log(`Full test: ${races} races. Marbles ${(parts[0]! / 60).toFixed(0)} min, every second ${(parts[1]! / 60).toFixed(0)} min, fresh races ${(parts[2]! / 60).toFixed(0)} min. Total ${(total / 3600).toFixed(1)} hours.`);
}

const t0 = performance.now();
if (args.includes('--time')) {
  await timeIt();
} else {
  if (only !== 'timing') await marbleTest();
  if (only !== 'marbles') await timingTest();
  console.log(quick ? '\nQUICK LOOK. This is not a pass, whatever it says.' : '\nFAIRNESS RESULTS');
  console.table(checks);
  console.log(`Took ${((performance.now() - t0) / 60_000).toFixed(1)} min. Rules and numbers: ${version}`);
  const passed = checks.every((c) => c.pass);
  if (!quick && !only) writeFileSync(resolve(saveDir, 'last-full-run.json'), JSON.stringify({ version, passed, checks }, null, 2));
  process.exitCode = passed ? 0 : 1;
}
for (const w of workers) await w.terminate();
