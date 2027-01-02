import { expect, test } from 'vitest';
import { Turtle } from '../src/sim/turtle.ts';
import { funnelMesh } from '../src/sim/mesh.ts';
import { loadTrack } from '../src/sim/track.ts';
import { data, newRace } from './fixtures.ts';

function funnelTrack(turn: number) {
  const t = new Turtle([0, 0, 80], 0);
  t.add('start_gate', { slopeIn: 8, slopeOut: 8 });
  t.add('ramp', { length: 45, slopeIn: 8, slopeOut: 4, widthIn: 18, taperIn: 32 });
  t.add('swirl_funnel', { turn });
  t.add('finish_line', { slopeIn: 5, slopeOut: 1 });
  return loadTrack(JSON.stringify(t.toTrack('Funnel rig')), data);
}

test.each([1, -1])('with turn %i the bowl faces up', (turn) => {
  const f = funnelTrack(turn).sections.find((s) => s.kind === 'funnel')!;
  if (f.kind !== 'funnel') return;
  const { vertices: v, indices: ix } = funnelMesh(f);
  const p = (i: number) => [v[i * 3]!, v[i * 3 + 1]!, v[i * 3 + 2]!] as const;
  for (let k = 0; k < 300; k += 3) {
    const [a, b, c] = [p(ix[k]!), p(ix[k + 1]!), p(ix[k + 2]!)];
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    expect(ny).toBeGreaterThan(0);
  }
});

test.each([1, -1])('with turn %i all marbles swirl down and out', (turn) => {
  const track = funnelTrack(turn);
  for (let seed = 1; seed <= 6; seed++) {
    const race = newRace(track, seed);
    race.runToEnd();
    expect(race.escapes, `seed ${seed}`).toBe(0);
    expect(race.results().every((r) => r.status === 'finished'), `seed ${seed}`).toBe(true);
    race.dispose();
  }
});
