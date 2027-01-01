import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import type { RacerView, ViewState } from '../src/app/contract.ts';
import type { V3 } from '../src/sim/dmath.ts';
import { loadTrack } from '../src/sim/track.ts';
import { Crew } from '../src/view/crew.ts';
import { Director, opposite, RULES, type Facing, type Lens, type OnAir, type Option } from '../src/view/director.ts';
import { Budget, windowBoxes, windowsFor } from '../src/view/layout.ts';
import { Sight } from '../src/view/sight.ts';
import { placeTrackside, samplesOf } from '../src/view/trackside.ts';
import { loadTrackText } from '../tools/node-data.ts';
import { data, newRace } from './fixtures.ts';

const DT = 1 / 60;
const plain = { features: [], finishS: 100 };
const track = loadTrack(loadTrackText('kitchen-table'), data);

const racer = (progress: number, over: Partial<RacerView> = {}): RacerView => ({
  speed: 4, progress, heading: [1, 0, 0], inBowl: false, racing: true, gap: 0, boosting: false, ...over,
});
const stateOf = (racers: RacerView[], over: Partial<ViewState> = {}): ViewState => ({
  phase: 'racing', seconds: 0, dt: DT, racers, players: [0], events: [], photo: null,
  order: racers.map((_, i) => i).sort((a, b) => racers[b]!.progress - racers[a]!.progress), ...over,
});
const option = (lens: Lens, subject = 0, over: Partial<Option> = {}): Option => ({
  lens, subject, spot: lens === 'trackside' ? 0 : -1, sees: true, shows: subject === 0 && lens !== 'eye' ? [0] : [], facing: [0, 1], fit: 1, ...over,
});
const air = (over: Partial<OnAir> = {}): OnAir => ({ sees: true, facing: [0, 1], ...over });
/** Runs the director for a while with the same things on offer. */
function run(d: Director, seconds: number, state: ViewState, offers: Option[], onAir: OnAir = air()): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) d.update(state, d.shot && onAir, () => offers);
}

describe('holding a shot', () => {
  test('a slightly better shot waits until the current one has had 2.5 seconds', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    run(d, DT, state, [option('overhead', 0, { fit: 3 })]);
    const better = [option('overhead'), option('trackside', 0, { fit: 4.5 })];
    run(d, 2.3, state, better);
    expect(d.shot?.lens).toBe('overhead');
    run(d, 0.8, state, better);
    expect(d.shot?.lens).toBe('trackside');
  });

  test('something much bigger may cut in early', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    run(d, DT, state, [option('overhead')]);
    run(d, 0.6, state, [option('overhead'), option('trackside', 0, { fit: 12 })]);
    expect(d.shot?.lens).toBe('trackside');
  });

  test('a shot that loses its marble is dropped, but not for an instant behind a post', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    const offers = [option('overhead', 0, { sees: false, shows: [] }), option('chase')];
    run(d, DT, state, [option('overhead')]);
    run(d, 0.3, state, offers, air({ sees: false }));
    expect(d.shot?.lens).toBe('overhead');
    run(d, 0.5, state, offers, air({ sees: false }));
    expect(d.shot?.lens).toBe('chase');
  });

  test('a camera that cannot see its marble is never picked', () => {
    const d = new Director(plain, 1);
    run(d, 5, stateOf([racer(10)]), [option('overhead'), option('trackside', 0, { sees: false, fit: 50 })]);
    expect(d.shot?.lens).toBe('overhead');
  });
});

describe('not turning the race around', () => {
  test('opposite means the other way along the track or from the other side of it', () => {
    expect(opposite([1, 0], [-1, 0])).toBe(true);
    expect(opposite([0, 1], [0, -1])).toBe(true);
    expect(opposite([1, 0], [0, 1])).toBe(false);
  });

  test('a view facing the other way needs one from above in between', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    const chase = option('chase', 0, { facing: [1, 0], fit: 2 });
    const back = option('trackside', 0, { facing: [-1, 0], fit: 9 });
    run(d, DT, state, [chase]);
    const seen: Lens[] = [];
    for (let t = 0; t < 9; t += DT) {
      const facing: Facing = d.shot!.lens === 'chase' ? [1, 0] : d.shot!.lens === 'trackside' ? [-1, 0] : [0, 1];
      const shot = d.update(state, air({ facing }), () => [chase, back, option('overhead', 0, { facing: [0, 1] })]);
      if (shot!.lens !== seen[seen.length - 1]) seen.push(shot!.lens);
    }
    expect(seen.slice(0, 3)).toEqual(['chase', 'overhead', 'trackside']);
  });
});

describe('what is worth watching', () => {
  test('the finish beats everything else', () => {
    const d = new Director(plain, 1);
    const busy = stateOf([racer(50, { boosting: true }), racer(50.1, { boosting: true }), racer(96)], { players: [], events: [{ t: 0, type: 'lead_change', racer: 0, value: 0 }] });
    d.update(busy, null, () => [option('overhead')]);
    expect(d.interest(busy, 2)).toBeGreaterThan(d.interest(busy, 0));
    run(d, 0.6, { ...busy, events: [] }, [option('overhead'), option('trackside', 1, { fit: 2 }), option('finish', 2)]);
    expect(d.shot).toMatchObject({ lens: 'finish', subject: 2 });
  });

  test('close pairs, new leaders and obstacles ahead all count', () => {
    const d = new Director({ features: [{ kind: 'pegs', s0: 42, s1: 50, turn: 0 }], finishS: 100 }, 1);
    const at = (...racers: RacerView[]): number => d.interest(stateOf([racer(60), ...racers], { players: [] }), 1);
    const alone = at(racer(20));
    expect(at(racer(20), racer(20.2))).toBeGreaterThan(alone);
    expect(at(racer(20), racer(21))).toBe(alone);
    expect(at(racer(40))).toBeGreaterThan(alone);
    d.note(stateOf([racer(60), racer(20)], { events: [{ t: 0, type: 'lead_change', racer: 1, value: 0 }] }));
    expect(at(racer(20))).toBeGreaterThan(alone);
  });

  test('a player with a boost left stays on screen whatever the others do', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(20), racer(40), racer(40.1)]);
    const offers = [option('overhead'), option('trackside', 1, { fit: 3 })];
    run(d, 8, state, offers);
    expect(d.shot?.subject).toBe(0);
    expect(d.waiting(state, 0)).toBe(true);
    const used = { t: 0, type: 'boost_used' as const, racer: 0 };
    d.note({ ...state, events: [{ ...used, value: 0 }, { ...used, value: 1 }] });
    expect(d.waiting(state, 0)).toBe(false);
  });
});

describe('the player at the controls', () => {
  test('their camera holds for 6 seconds, then the director takes over', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    const offers = [option('overhead', 0, { fit: 20 }), option('chase'), option('eye')];
    run(d, 1, state, offers);
    d.next();
    run(d, 5.9, state, offers);
    expect(d.shot?.lens).toBe('chase');
    run(d, 0.7, state, offers);
    expect(d.shot?.lens).toBe('overhead');
  });

  test('pressing twice skips on twice, and past cameras that see nothing', () => {
    const d = new Director(plain, 1);
    const state = stateOf([racer(10)]);
    const offers = [option('overhead'), option('trackside', 0, { sees: false }), option('chase'), option('eye')];
    run(d, DT, state, [option('overhead')]);
    d.next();
    d.next();
    run(d, DT, state, offers);
    expect(d.shot?.lens).toBe('eye');
  });
});

describe('when the computer is slow', () => {
  const run = (b: Budget, seconds: number, dt: number | (() => number)): void => {
    for (let t = 0; t < seconds; t += typeof dt === 'number' ? dt : dt()) b.watch(typeof dt === 'number' ? dt : dt());
  };

  test('good frames and hidden tabs change nothing', () => {
    const b = new Budget(2);
    run(b, 10, 1 / 60);
    b.watch(5);
    expect([b.ratio, b.allowed]).toEqual([2, 2]);
  });

  test('the picture gets softer before any window goes', () => {
    const b = new Budget(2);
    // Each step down in sharpness really does help here.
    run(b, 12, () => ({ 2: 0.05, 1.5: 0.035, 1: 0.02 })[b.ratio]!);
    expect([b.ratio, b.allowed]).toEqual([1, 2]);
  });

  test('a screen held at 30 frames a second keeps its sharpness and both windows', () => {
    const b = new Budget(2);
    run(b, 30, 1 / 30);
    expect([b.ratio, b.allowed]).toEqual([2, 2]);
  });

  test('windows go one at a time if it is still very slow, but never below the number needed', () => {
    const b = new Budget(1);
    run(b, 2.1, 0.06);
    expect(b.allowed).toBe(1);
    run(b, 2.1, 0.06);
    expect(b.allowed).toBe(0);
  });

  test('what it learned lasts into the next race', () => {
    const b = new Budget(1);
    run(b, 2.1, 0.06);
    b.restart();
    expect(b.allowed).toBe(1);
  });
});

test('two players always have both windows, whatever the layout or speed', () => {
  expect(windowsFor('broadcast', 2, 1)).toBe(2);
  expect(windowsFor('broadcast', 1, 1)).toBe(1);
  expect(windowsFor('big', 2, 1)).toBe(0);
  expect(windowsFor('big', 2, 2)).toBe(2);
  expect(windowsFor('broadcast', 0, 2)).toBe(2);
});

test('camera presses before the drop or during a photo finish are not saved up', () => {
  const marbles = data.marbles.map(() => ({ position: new THREE.Vector3() }));
  const race = newRace(track, 1);
  race.positions().forEach((p, i) => marbles[i]!.position.set(...p));
  const racers = data.marbles.map((_, i) => racer(race.progressOf(i), { heading: race.headingOf(i) }));
  const play = (presses: number): string => {
    const crew = new Crew({ marbles }, track, 1);
    crew.update(stateOf(racers, { phase: 'countdown' }));
    for (let i = 0; i < presses; i++) crew.next();
    crew.update(stateOf(racers));
    return `${crew.director.shot!.lens} ${crew.director.manual}`;
  };
  expect(play(3)).toBe(play(0));
  race.dispose();
});

test('windows are 16:9, on screen, and clear of the buttons and the camera name', () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768], [420, 800]] as const) {
    const boxes = windowBoxes(w, h, 2);
    for (const b of boxes) {
      expect(b.width / b.height).toBeCloseTo(16 / 9, 1);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(w);
      expect(b.y + b.height).toBeLessThanOrEqual(h - (b.x < w / 2 ? 90 : 50));
    }
    expect(boxes[0]!.x + boxes[0]!.width).toBeLessThan(boxes[1]!.x);
  }
});

describe('fixed cameras along the real track', () => {
  const sight = new Sight(track);
  const spots = placeTrackside(track, sight);

  test('there is one for about every 1.5 m of real track', () => {
    expect(spots.length).toBe(Math.round(track.finishS / 15));
  });

  test('none is in wood, under the track or on the table, and each sees its stretch', () => {
    const samples = samplesOf(track);
    for (const spot of spots) {
      expect(sight.room(spot.pos)).toBe(true);
      const mine = samples.filter((p) => p.s >= spot.s0 && p.s <= spot.s1);
      const seen = mine.filter((p) => sight.clear(spot.pos, p.mid));
      expect(seen.length / mine.length).toBeGreaterThan(0.85);
    }
  });

  test('sight is blocked by wood, and not by air', () => {
    const c = track.checkpoints[3]!.ring.c;
    const above: V3 = [c[0], c[1] + 2, c[2]];
    const on: V3 = [c[0], c[1] + 0.08, c[2]];
    expect(sight.clear(above, on)).toBe(true);
    expect(sight.clear([c[0], c[1] - 1, c[2]], on)).toBe(false);
    expect(sight.room([c[0], c[1] - 1, c[2]])).toBe(false);
  });
});

/** A real race through the whole crew: every cut, and how often the player could see their marble. */
function film(seed: number, player: number): { shots: string[]; lengths: number[]; seen: number; turned: number; twins: number; windows: number } {
  const marbles = data.marbles.map(() => ({ position: new THREE.Vector3() }));
  const crew = new Crew({ marbles }, track, seed);
  const race = newRace(track, seed);
  const shots: string[] = [];
  const lengths: number[] = [];
  let told = 0;
  let seen = 0;
  let frames = 0;
  let turned = 0;
  let twins = 0;
  let windows = 0;
  let last: { lens: Lens; facing: Facing } | null = null;
  while (race.statusOf(player) === 'racing') {
    for (let k = 0; k < 4; k++) race.step();
    race.positions().forEach((p, i) => marbles[i]!.position.set(...p));
    const racers = data.marbles.map((_, i) => racer(race.progressOf(i), {
      speed: race.speedOf(i), heading: race.headingOf(i), inBowl: race.inBowl(i), racing: race.statusOf(i) === 'racing',
    }));
    const state = stateOf(racers, { players: [player], order: race.standings(), events: race.events.slice(told), seconds: race.time });
    told = race.events.length;
    crew.update(state);
    const shot = crew.director.shot!;
    const id = `${shot.lens} ${shot.subject} ${shot.spot}`;
    const facing = crew.main.facing(state);
    if (id !== shots[shots.length - 1]) {
      if (last && last.lens !== 'overhead' && shot.lens !== 'overhead' && opposite(last.facing, facing)) turned++;
      shots.push(id);
      lengths.push(0);
    }
    lengths[lengths.length - 1]! += DT;
    last = { lens: shot.lens, facing };
    frames++;
    windows += crew.windows.length;
    // Two views from above into the same bowl are the same picture.
    const intoBowl = crew.shots.filter((x) => x.lens === 'overhead' && racers[x.subject]!.inBowl);
    if (intoBowl.length > 1) twins++;
    if (crew.scout.sees(crew.main.camera, player)) seen++;
  }
  return { shots, lengths, seen: seen / frames, turned, twins: twins / frames, windows: windows / frames };
}

describe('a whole race on camera', () => {
  const a = film(5, 3);

  test('no two views show the same picture of the funnel, and windows are rarely missing', () => {
    expect(a.twins).toBe(0);
    expect(a.windows).toBeGreaterThan(1.7);
  });

  test('the same seed gives the same shots', () => {
    expect(film(5, 3).shots).toEqual(a.shots);
  });

  test('the player sees their marble nearly all the time, in shots that last', () => {
    expect(a.seen).toBeGreaterThan(0.93);
    expect(a.turned).toBe(0);
    expect(a.shots.length).toBeGreaterThan(4);
    const whole = a.lengths.slice(0, -1);
    expect(whole.filter((s) => s < RULES.minHold - 0.1).length).toBeLessThanOrEqual(1);
  });
});
