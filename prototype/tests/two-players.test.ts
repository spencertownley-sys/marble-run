import * as THREE from 'three';
import { expect, test } from 'vitest';
import { loadTrack } from '../src/sim/track.ts';
import { Crew } from '../src/view/crew.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const track = loadTrack(loadTrackText('kitchen-table'), data);

/** How often each player can see their own marble somewhere on screen, and the longest they can't, in seconds. */
function watch(seed: number, players: [number, number]): { seen: number; blind: number }[] {
  const marbles = data.marbles.map(() => ({ position: new THREE.Vector3() }));
  const crew = new Crew({ marbles }, track, seed);
  const race = newRace(track, seed);
  const tally = players.map(() => ({ seen: 0, frames: 0, gone: 0, blind: 0 }));
  let told = 0;
  while (players.some((p) => race.statusOf(p) === 'racing')) {
    for (let k = 0; k < 4; k++) race.step();
    race.positions().forEach((p, i) => marbles[i]!.position.set(...p));
    crew.update({
      phase: 'racing', seconds: race.time, dt: 1 / 60, order: race.standings(), players, photo: null, events: race.events.slice(told),
      racers: data.marbles.map((_, i) => ({
        speed: race.speedOf(i), progress: race.progressOf(i), heading: race.headingOf(i), inBowl: race.inBowl(i),
        racing: race.statusOf(i) === 'racing', gap: 0, boosting: false,
      })),
    });
    told = race.events.length;
    players.forEach((p, k) => {
      if (race.statusOf(p) !== 'racing') return;
      const t = tally[k]!;
      const on = [crew.main.camera, ...crew.windows.map((w) => w.camera)].some((c) => crew.scout.sees(c, p))
        || crew.shots.some((s) => s.lens === 'eye' && s.subject === p);
      t.frames++;
      if (on) t.seen++;
      t.gone = on ? 0 : t.gone + 1 / 60;
      t.blind = Math.max(t.blind, t.gone);
    });
  }
  race.dispose();
  return tally.map((t) => ({ seen: t.seen / t.frames, blind: t.blind }));
}

test('both players can nearly always see their own marble somewhere on screen', () => {
  const all = [11, 12, 13, 14].flatMap((seed) => watch(seed, [0, 3]));
  for (const a of all) {
    expect(a.seen).toBeGreaterThan(0.93);
    expect(a.blind).toBeLessThan(1.5);
  }
});
