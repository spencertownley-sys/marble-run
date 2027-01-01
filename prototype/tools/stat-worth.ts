/**
 * npm run stat-worth [races]: what one more point in each stat is worth, in seconds, on every piece.
 * Races random builds from all 85. If the four columns are close, no stat is the one to buy.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { GameData, MarbleDef } from '../src/sim/data.ts';
import { Rng } from '../src/sim/rng.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText } from './node-data.ts';

const data = loadGameData();
const track = loadTrack(loadTrackText('kitchen-table'), data);
const PIECES = track.pieces.length;
interface Row { s: number[]; piece: number[]; total: number; place: number }

const builds: number[][] = [];
for (let h = 1; h <= 5; h++) for (let r = 1; r <= 5; r++) for (let g = 1; g <= 5; g++) {
  const b = 12 - h - r - g;
  if (b >= 1 && b <= 5) builds.push([h, r, g, b]);
}

/** Least squares with the worths held to add up to zero, since every marble spends the same 12 points. */
function worth(rows: Row[], y: (r: Row) => number): number[] {
  const mean = rows.reduce((a, r) => a + y(r), 0) / rows.length;
  const A = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => rows.reduce((a, r) => a + (r.s[i]! - 3) * (r.s[j]! - 3), 0) + rows.length));
  const b = [0, 1, 2, 3].map((i) => rows.reduce((a, r) => a + (r.s[i]! - 3) * (y(r) - mean), 0));
  for (let i = 0; i < 4; i++) {
    for (let k = i + 1; k < 4; k++) {
      const f = A[k]![i]! / A[i]![i]!;
      for (let j = i; j < 4; j++) A[k]![j]! -= f * A[i]![j]!;
      b[k]! -= f * b[i]!;
    }
  }
  const x = [0, 0, 0, 0];
  for (let i = 3; i >= 0; i--) x[i] = (b[i]! - [0, 1, 2, 3].reduce((a, j) => (j > i ? a + A[i]![j]! * x[j]! : a), 0)) / A[i]![i]!;
  return x.map((v) => -v);
}

if (isMainThread) {
  const count = Number(process.argv[2] ?? 240);
  const rows: Row[] = [];
  const t0 = performance.now();
  await Promise.all([0, 1, 2, 3].map((w) => new Promise<void>((done, fail) => {
    const k = new Worker(new URL(import.meta.url), { workerData: { w, count } });
    k.on('message', (m: Row[]) => rows.push(...m));
    k.on('error', fail);
    k.on('exit', () => done());
  })));
  const cells = (v: number[]): Record<string, string> => Object.fromEntries(['Heft', 'Roll', 'Grip', 'Bounce'].map((n, i) => [n, v[i]!.toFixed(3)]));
  console.log('Seconds gained by one more point (the four add up to zero)');
  const table = track.pieces.map((p, i) => ({ piece: `${i} ${p.type}`, ...cells(worth(rows, (r) => r.piece[i]!)) }));
  console.table([...table, { piece: 'WHOLE RACE', ...cells(worth(rows, (r) => r.total)) }]);
  const stats = ['Heft', 'Roll', 'Grip', 'Bounce'];
  console.log('Win % by level (12.5 is even)');
  console.table(Object.fromEntries(stats.map((n, i) => [n, Object.fromEntries([1, 2, 3, 4, 5].map((l) => {
    const m = rows.filter((r) => r.s[i] === l);
    return [l, ((100 * m.filter((r) => r.place === 1).length) / m.length).toFixed(1)];
  }))])));
  console.log(`${count} races, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else {
  const { default: RAPIER } = await import('@dimforge/rapier3d-deterministic-compat');
  const { Race } = await import('../src/sim/race.ts');
  const { Bots, computerRacers } = await import('../src/sim/bots.ts');
  await RAPIER.init();
  const { w, count } = workerData as { w: number; count: number };
  const rows: Row[] = [];
  for (let seed = 1 + w; seed <= count; seed += 4) {
    const rng = new Rng(seed, 99);
    const picks = data.marbles.map(() => builds[Math.floor(rng.next() * builds.length)]!);
    const marbles: MarbleDef[] = picks.map(([heft, roll, grip, bounce], i) => ({
      ...data.marbles[i]!, stats: { heft: heft!, roll: roll!, grip: grip!, bounce: bounce! },
    }));
    const mine: GameData = { ...data, marbles };
    const racers = computerRacers(mine, seed);
    const race = new Race(RAPIER, mine, track, { seed, racers, record: false });
    const bots = new Bots(mine, seed, racers, track.typicalSeconds);
    while (!race.done) {
      bots.act(race);
      race.step();
    }
    for (const r of race.results()) {
      if (r.seconds === null) continue;
      const enter: number[] = [0];
      for (const e of race.events) if (e.type === 'checkpoint' && e.racer === r.racer) enter[track.checkpoints[e.value]!.ring.piece] = e.t;
      enter[PIECES] = r.seconds;
      for (let i = PIECES - 1; i > 0; i--) enter[i] ??= enter[i + 1]!;
      rows.push({ s: picks[r.racer]!, piece: track.pieces.map((_, i) => enter[i + 1]! - enter[i]!), total: r.seconds, place: r.place });
    }
    race.dispose();
  }
  parentPort!.postMessage(rows);
}
