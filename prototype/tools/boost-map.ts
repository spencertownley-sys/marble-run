/**
 * npm run boost-map -- [races] [boost|all] [--places] [--seconds] [--set=...]
 * What a press is worth, in seconds gained, for a clock racer, a random racer and a reading racer. For tuning.
 *
 * One marble runs alone, and the gain is measured where the road next turns chaotic (pegs, a funnel or the spinner) or at the
 * finish. That leaves out traffic and luck, so a few hundred cheap races give a clear answer. The real test is
 * `npm run fairness`.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { PLAYABLE } from '../src/sim/boosts.ts';
import { loadTrack } from '../src/sim/track.ts';
import { loadGameData, loadTrackText } from './node-data.ts';

const data = loadGameData();
// --set=physics.cornerFree=13,grip.seconds=1.2 tries numbers without touching the files.
for (const pair of (process.argv.find((a) => a.startsWith('--set='))?.slice(6) ?? '').split(',').filter(Boolean)) {
  const [path, value] = pair.split('=') as [string, string];
  const [where, key] = path.split('.') as [string, string];
  const target = (where === 'physics' ? data.physics : data.boosts.list.find((b) => b.id === where)) as unknown as Record<string, number> | undefined;
  if (!target || target[key] === undefined) throw new Error(`Nothing called ${path}`);
  target[key] = Number(value);
}
const track = loadTrack(loadTrackText('kitchen-table'), data);
const LAST = Math.ceil(track.typicalSeconds);
interface Row { boost: string; at: number; gain: number; glow: boolean; place: string; speed: number; pressed: number }

if (isMainThread) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const count = Number(args[0] ?? 96);
  const boosts = args[1] && args[1] !== 'all' ? [args[1]] : PLAYABLE;
  const rows: Row[] = [];
  const t0 = performance.now();
  await Promise.all([0, 1, 2, 3].map((w) => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: { w, count, boosts } });
    worker.on('message', (m: Row[]) => rows.push(...m));
    worker.on('error', fail);
    worker.on('exit', () => done());
  })));
  const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const table: Record<string, Record<string, string | number>> = {};
  for (const b of boosts) {
    const mine = rows.filter((r) => r.boost === b);
    const at = (t: number): number => mean(mine.filter((r) => r.at === t).map((r) => r.gain));
    const secs = Array.from({ length: LAST + 1 }, (_, t) => t);
    const curve = secs.map(at);
    if (process.argv.includes('--seconds')) secs.forEach((t) => console.log(b.padEnd(12), String(t).padStart(3), curve[t]!.toFixed(3).padStart(7), (curve[t]! > 0 ? '#' : '-').repeat(Math.round(Math.abs(curve[t]!) * 80))));
    if (process.argv.includes('--places')) {
      const places = [...new Set(mine.map((r) => r.place))].filter((p) => p).sort((x, y) => parseFloat(x) - parseFloat(y));
      for (const p of places) {
        const m = mine.filter((r) => r.place === p);
        const g = mean(m.map((r) => r.gain));
        const se = Math.sqrt(mean(m.map((r) => (r.gain - g) ** 2)) / m.length);
        console.log(b.padEnd(12), p.padEnd(22), g.toFixed(3).padStart(7), `±${se.toFixed(3)}`, `speed ${mean(m.map((r) => r.speed)).toFixed(1)}`, `glow ${(100 * mean(m.map((r) => +r.glow))).toFixed(0)}%`, `(${m.length})`);
      }
    }
    const reading = mine.filter((r) => r.at === -1);
    const random = mean(curve);
    const best = secs.reduce((a, t) => (curve[t]! > curve[a]! ? t : a), 0);
    const read = mean(reading.map((r) => r.gain));
    table[b] = {
      random: random.toFixed(3), reading: read.toFixed(3), 'best clock': `${curve[best]!.toFixed(3)} at ${best} s`,
      'clock edge / reading edge': ((curve[best]! - random) / (read - random)).toFixed(2),
      'reader pressed': `${(100 * mean(reading.map((r) => +(r.pressed >= 0)))).toFixed(0)}%`,
      'reader gained': `${(100 * mean(reading.map((r) => +(r.gain > 0.1)))).toFixed(0)}%`,
    };
  }
  console.table(table);
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else {
  const { setUp, tick } = await import('./timing.ts');
  const { w, count, boosts } = workerData as { w: number; count: number; boosts: string[] };
  const starts = track.pieces.map((_, i) => track.checkpoints.find((c) => c.ring.piece === i)?.s ?? track.features.find((f) => f.kind === 'funnel')!.s0);
  const placeOf = (s: number): string => {
    let i = 0;
    while (i + 1 < starts.length && s >= starts[i + 1]!) i++;
    const third = Math.min(2, Math.floor((3 * (s - starts[i]!)) / ((starts[i + 1] ?? track.endS) - starts[i]!)));
    return `${i}.${third + 1} ${track.pieces[i]!.type}`;
  };
  type Run = ReturnType<typeof setUp>;
  const chaos = track.features.filter((f) => f.kind !== 'curve').map((f) => f.s0);
  const goal = (s: number): number => chaos.find((c) => c > s) ?? track.finishS;
  /** Runs to a place, noting when each goal was first reached. */
  const reach = (r: Run, s: number, times: Map<number, number>): number => {
    while (!times.has(s)) {
      const before = r.race.progressOf(0);
      if (r.race.done || r.race.statusOf(0) !== 'racing') return r.race.secondsOf(0) ?? r.race.time;
      tick(r);
      const now = r.race.progressOf(0);
      for (const g of [...chaos, track.finishS]) {
        if (!times.has(g) && now >= g) times.set(g, r.race.time - ((now - g) / Math.max(now - before, 1e-9)) / data.physics.stepsPerSecond);
      }
    }
    return times.get(s)!;
  };
  const out: Row[] = [];
  for (let seed = 1 + w; seed <= count; seed += 4) {
    for (const boost of boosts) {
      const trunk = setUp(data, track, seed, { habit: 'none' }, [boost], true);
      const reader = trunk.bots.withPlan(0, { habit: 'reading' });
      const times = new Map<number, number>();
      const splits: { row: Row; goal: number; time: number | null }[] = [];
      const split = (at: number): void => {
        const copy = { race: trunk.race.fork(), bots: trunk.bots.fork(), me: 0 };
        const s = copy.race.progressOf(0);
        const row: Row = { boost, at, gain: 0, glow: copy.race.glows(0, 0), place: at < 0 ? '' : placeOf(s), speed: copy.race.speedOf(0), pressed: copy.race.time };
        copy.race.press(0, 0);
        while (copy.race.slots(0)[0]!.left > 0 && copy.race.slots(0)[0]!.did === 0 && !copy.race.done) tick(copy);
        const g = goal(Math.max(s, copy.race.slots(0)[0]!.did > 0 ? copy.race.progressOf(0) : s));
        splits.push({ row, goal: g, time: copy.race.slots(0)[0]!.did > 0 ? reach(copy, g, new Map()) : null });
        copy.race.dispose();
      };
      let t = 0;
      let read = false;
      while (!trunk.race.done && trunk.race.statusOf(0) === 'racing') {
        if (t <= LAST && trunk.race.time >= t - 1e-9) split(t++);
        if (!read && reader.wants(trunk.race, 0).length > 0) {
          read = true;
          split(-1);
        }
        const before = trunk.race.progressOf(0);
        tick(trunk);
        const now = trunk.race.progressOf(0);
        for (const g of [...chaos, track.finishS]) {
          if (!times.has(g) && now >= g) times.set(g, trunk.race.time - ((now - g) / Math.max(now - before, 1e-9)) / data.physics.stepsPerSecond);
        }
      }
      trunk.race.dispose();
      for (const s of splits) out.push({ ...s.row, gain: s.time === null ? 0 : (times.get(s.goal) ?? s.time) - s.time });
      for (; t <= LAST; t++) out.push({ boost, at: t, gain: 0, glow: false, place: '', speed: 0, pressed: t });
      if (!read) out.push({ boost, at: -1, gain: 0, glow: false, place: '', speed: 0, pressed: -1 });
    }
  }
  parentPort!.postMessage(out);
}
