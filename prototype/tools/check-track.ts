/** npm run check-track [races] [track]: how a track races, piece by piece. */
import { loadTrack } from '../src/sim/track.ts';
import { median, runRaces, summarize } from './batch.ts';
import { loadGameData, loadTrackText } from './node-data.ts';

const count = Number(process.argv[2] ?? 60);
const name = process.argv[3] ?? 'kitchen-table';
const data = loadGameData();
const track = loadTrack(loadTrackText(name), data);
const t0 = performance.now();
const races = await runRaces(name, Array.from({ length: count }, (_, i) => i + 1));
const wall = (performance.now() - t0) / 1000;
console.log(summarize(races));

const spread = (v: number[]): number => {
  const m = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length));
};
const rows = track.pieces.map((p, i) => {
  const enter = races.flatMap((r) => r.splits.filter((s) => s[1] === i).map((s) => s[2]));
  const trouble = (kind: string): number => races.flatMap((r) => r.trouble).filter(([k, at]) => k === kind && at === i).length;
  return {
    piece: `${i} ${p.type}`, 'typical entry s': enter.length ? Number(median(enter).toFixed(2)) : 0, 'spread s': Number(spread(enter).toFixed(2)),
    stuck: trouble('stuck'), reset: trouble('reset'), escape: trouble('escape'), out: trouble('out'),
  };
});
console.table(rows);
console.table(
  data.marbles.map((m, i) => {
    const mine = races.map((r) => r.results.find((x) => x.racer === i)!);
    return {
      marble: m.name,
      'win %': Number(((100 * mine.filter((r) => r.place === 1).length) / count).toFixed(1)),
      'average place': Number((mine.reduce((n, r) => n + r.place, 0) / count).toFixed(2)),
      'typical s': Number(median(mine.flatMap((r) => (r.seconds === null ? [] : [r.seconds]))).toFixed(2)),
    };
  }),
);
console.log(`${count} races in ${wall.toFixed(1)} s = ${(count / wall).toFixed(1)} races a second`);
