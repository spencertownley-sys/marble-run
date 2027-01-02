/**
 * npm run fairness             the full test from Game Design section 5. Only this counts as a pass.
 * npm run fairness -- --quick  a rough look in a few minutes, for everyday checks.
 * npm run fairness -- --time   measures this computer and says how long the full test will take.
 *
 * Finished races are saved as it goes, so a stopped run picks up where it left off. They are thrown away
 * the moment any rule, number or track changes.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadTrack } from '../src/sim/track.ts';
import type { Answer, Job } from './fairness-worker.ts';
import { dataDir, loadGameData, loadTrackText, trackIds } from './node-data.ts';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const limits = JSON.parse(readFileSync(resolve(dataDir, 'fairness.json'), 'utf8')) as {
  marbleWinPercent: { min: number; max: number };
  oneTrackMaxPercent: number;
  full: { racesPerTrack: number };
  quick: { racesPerTrack: number };
};
const data = loadGameData();
const ids = trackIds();

function fingerprint(): string {
  const h = createHash('sha256');
  const sim = resolve(import.meta.dirname, '../src/sim');
  for (const f of readdirSync(sim).sort()) h.update(f).update(readFileSync(resolve(sim, f)));
  h.update(readFileSync(resolve(import.meta.dirname, 'fairness-worker.ts')));
  for (const f of readdirSync(dataDir).filter((n) => n.endsWith('.json') && n !== 'fairness.json').sort()) h.update(f).update(readFileSync(resolve(dataDir, f)));
  for (const id of ids) h.update(id).update(loadTrackText(id));
  h.update(readFileSync(resolve(import.meta.dirname, '../package-lock.json')));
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
const keyOf = (job: Job): string => `${job.track} ${job.seed}`;

const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL('./fairness-worker.ts', import.meta.url)));

async function runAll(jobs: Job[], save = true): Promise<Answer[]> {
  const out: Answer[] = jobs.map((job) => (save ? saved.get(keyOf(job)) : undefined) ?? NaN);
  const todo = jobs.flatMap((_, i) => (Number.isNaN(out[i]) ? [i] : []));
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
      if (save) appendFileSync(saveFile, `${JSON.stringify([keyOf(jobs[current]!), answer])}\n`);
      done++;
      const now = performance.now();
      if (now - told > 60_000) {
        told = now;
        console.log(`  ${jobs.length - todo.length + done} of ${jobs.length} races, about ${(((now - t0) / done) * (todo.length - done) / 60_000).toFixed(0)} min left`);
      }
      more();
    };
    w.on('error', fail);
    w.on('message', take);
    more();
  })));
  return out;
}

const jobsFor = (each: number, from = 24): Job[] => Array.from({ length: each }, (_, k) => ids.map((track) => ({ track, seed: from + k }))).flat();
const percent = (wins: Answer[], i: number): number => (100 * wins.filter((w) => w === i).length) / Math.max(1, wins.length);

async function timeIt(): Promise<void> {
  const jobs = jobsFor(Math.ceil(120 / ids.length));
  const t0 = performance.now();
  await runAll(jobs, false);
  const each = (performance.now() - t0) / 1000 / jobs.length;
  const races = limits.full.racesPerTrack * ids.length;
  console.log(`${(1 / each).toFixed(1)} races a second on ${workers.length} threads.`);
  console.log(`Full test: ${races} races on ${ids.length} tracks, about ${((each * races) / 60).toFixed(0)} minutes.`);
}

async function marbleTest(): Promise<void> {
  const t0 = performance.now();
  const each = (quick ? limits.quick : limits.full).racesPerTrack;
  const jobs = jobsFor(each);
  const wins = await runAll(jobs);
  const on = (id: string): Answer[] => wins.filter((_, i) => jobs[i]!.track === id);
  const { min, max } = limits.marbleWinPercent;
  const best = new Map(ids.map((id) => {
    const shares = data.marbles.map((_, i) => percent(on(id), i));
    return [id, shares.indexOf(Math.max(...shares))];
  }));
  const rows = data.marbles.map((m, i) => ({
    marble: m.name, all: percent(wins, i), ...Object.fromEntries(ids.map((id) => [id, percent(on(id), i)])),
    bestOn: ids.filter((id) => best.get(id) === i).map((id) => loadTrack(loadTrackText(id), data).name).join(', ') || 'none',
  }));
  console.log(`\nMARBLE TEST: win % over ${each} races on each of ${ids.length} tracks. An even share is 12.5%.`);
  console.table(rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? v.toFixed(1) : v]))));
  const shares = rows.map((r) => r.all);
  const most = Math.max(...ids.flatMap((id) => data.marbles.map((_, i) => percent(on(id), i))));
  const never = rows.filter((r) => r.bestOn === 'none').map((r) => r.marble);
  const checks = [
    { check: 'Across all tracks, every marble wins its share', result: `${Math.min(...shares).toFixed(1)}% to ${Math.max(...shares).toFixed(1)}%`, limit: `${min}% to ${max}%`, pass: shares.every((s) => s >= min && s <= max) },
    { check: 'No marble owns a track', result: `${most.toFixed(1)}% at most`, limit: `${limits.oneTrackMaxPercent}% or less`, pass: most <= limits.oneTrackMaxPercent },
    { check: 'Every marble is the best pick somewhere', result: never.length ? `never: ${never.join(', ')}` : 'yes', limit: 'all 8', pass: never.length === 0 },
  ];
  console.log(quick ? 'QUICK LOOK. This is not a pass, whatever it says.' : 'FAIRNESS RESULTS');
  console.table(checks);
  console.log(`Took ${((performance.now() - t0) / 60_000).toFixed(1)} min. Rules and numbers: ${version}`);
  const passed = checks.every((c) => c.pass);
  if (!quick) writeFileSync(resolve(saveDir, 'last-full-run.json'), JSON.stringify({ version, passed, checks, rows }, null, 2));
  process.exitCode = passed ? 0 : 1;
}

if (args.includes('--time')) await timeIt();
else await marbleTest();
for (const w of workers) await w.terminate();
