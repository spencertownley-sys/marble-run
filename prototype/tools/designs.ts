/**
 * npm run designs [races per design] [level,level]: is any marble a player can design stronger than the starters?
 * Every way to split 12 points races seven starters, the way it would in the game, spread over every level.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { blankMarble, LEAST, lineUp, MOST, POINTS } from '../src/app/marbles.ts';
import type { MarbleDef, Stats } from '../src/sim/data.ts';
import { Race } from '../src/sim/race.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText, trackIds } from './node-data.ts';

interface Row { design: number; track: number; races: number; wins: number; last: number }

const designs: Stats[] = [];
for (let heft = LEAST; heft <= MOST; heft++) for (let roll = LEAST; roll <= MOST; roll++) for (let grip = LEAST; grip <= MOST; grip++) {
  const bounce = POINTS - heft - roll - grip;
  if (bounce >= LEAST && bounce <= MOST) designs.push({ heft, roll, grip, bounce });
}
const SEED = 7_000_000;

if (isMainThread) {
  const per = Number(process.argv[2] ?? 48);
  const ids = process.argv[3]?.split(',') ?? trackIds();
  const t0 = performance.now();
  const sums = designs.map(() => ({ races: 0, wins: 0, last: 0, best: 0 }));
  const workers = Math.max(1, availableParallelism() - 1);
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<void>((done, fail) => {
    const k = new Worker(new URL(import.meta.url), { workerData: { w, workers, per, ids } });
    k.on('message', (r: Row) => {
      const s = sums[r.design]!;
      s.races += r.races;
      s.wins += r.wins;
      s.last += r.last;
      s.best = Math.max(s.best, r.wins / r.races);
    });
    k.on('error', fail);
    k.on('exit', () => done());
  })));
  const percent = (v: number): string => `${(100 * v).toFixed(1)}%`;
  const rows = sums.map((s, i) => ({ ...designs[i]!, share: s.wins / s.races, wins: percent(s.wins / s.races), 'best level': percent(s.best), 'last place': percent(s.last / s.races) }))
    .sort((a, b) => b.share - a.share).map(({ share: _, ...r }) => r);
  console.log('Strongest designs (12.5% is even)');
  console.table(rows.slice(0, 12));
  console.log('Weakest designs');
  console.table(rows.slice(-8));
  const races = sums.reduce((n, s) => n + s.races, 0);
  console.log(`${races} races on ${ids.length} levels, ${((performance.now() - t0) / 1000).toFixed(0)} s. Luck alone moves a win share by about ${percent(Math.sqrt((0.125 * 0.875) / sums[0]!.races))}.`);
} else {
  await RAPIER.init();
  const { w, workers, per, ids } = workerData as { w: number; workers: number; per: number; ids: string[] };
  const data = loadGameData();
  const each = Math.max(1, Math.round(per / ids.length));
  ids.forEach((id, t) => {
    const track = loadTrack(loadTrackText(id), data);
    designs.forEach((stats, design) => {
      if ((design + t) % workers !== w) return;
      const own: MarbleDef = { ...blankMarble('own-test'), stats };
      const { field, racers } = lineUp(data.marbles, [...data.marbles, own], [{ marble: data.marbles.length }]);
      const mine = racers[0]!.marble;
      const row: Row = { design, track: t, races: each, wins: 0, last: 0 };
      for (let n = 0; n < each; n++) {
        const race = new Race(RAPIER, { ...data, marbles: field }, track, { seed: SEED + design * 1000 + n, racers: field.map((m) => ({ name: m.name, marble: m.id })), record: false });
        race.runToEnd();
        const order = race.results();
        if (order[0]!.racer === mine) row.wins++;
        if (order.at(-1)!.racer === mine) row.last++;
        race.dispose();
      }
      parentPort!.postMessage(row);
    });
  });
}
