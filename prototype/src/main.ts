import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import './ui/style.css';
import { gameData, trackText } from './game-data.ts';
import { boostOf, PLAYABLE } from './sim/boosts.ts';
import { Bots, computerRacers } from './sim/bots.ts';
import { Race } from './sim/race.ts';
import { loadTrack } from './sim/track.ts';
import { clockText, Hud } from './ui/hud.ts';
import type { Choice } from './ui/setup.ts';
import { CAMERA_NAMES, Cameras, type CameraMode } from './view/cameras.ts';
import { Stage } from './view/stage.ts';

/**
 * For checking the game: ?seed=5 picks the race, ?at=12 freezes it at 12 seconds, ?cam=free picks a camera,
 * ?auto lets the computer press your buttons, ?marble=gecko&boosts=grip,tailwind makes the picks.
 */
const params = new URLSearchParams(location.search);
const GATE_SECONDS = 0.18;

async function start(host: HTMLElement): Promise<void> {
  await Promise.all([RAPIER.init(), document.fonts.load('600 40px "Barlow Condensed"')]);
  const track = loadTrack(trackText, gameData);
  const stage = new Stage(host, gameData, track);
  const cams = new Cameras(stage);
  const hud = new Hud(host, gameData.marbles, PLAYABLE.map((id) => boostOf(gameData, id)));
  const choice: Choice = {
    marble: Math.max(0, gameData.marbles.findIndex((m) => m.id === params.get('marble'))),
    boosts: params.get('boosts')?.split(',').slice(0, 2) ?? ['tailwind', 'grip'],
  };

  let race: Race;
  let bots: Bots;
  let seconds = 0;
  let phase: 'ready' | 'racing' | 'over' = 'ready';
  let frozen = false;

  /** Sets up a race. Everyone but the player is a computer racer, and the seed decides how they play. */
  const load = (seed: number): void => {
    race?.dispose();
    const field = computerRacers(gameData, seed);
    const me = field[choice.marble]!;
    const racers = field.map((r) => (r === me ? { name: r.name, marble: r.marble, boosts: [...choice.boosts] } : r));
    bots = new Bots(gameData, seed, field.map((r) => ({ habit: r !== me ? r.habit : params.has('auto') ? 'reading' : 'none' })), track.typicalSeconds);
    stage.setMine(choice.marble);
    hud.setMine(choice.marble);
    race = new Race(RAPIER, gameData, track, { seed, racers, record: true });
    seconds = 0;
    racers.forEach((_, i) => stage.hideMarble(i, false));
    stage.setGate(0);
    cams.cut();
    stage.setLabels(false);
  };
  const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  const resize = (): void => {
    stage.renderer.setSize(window.innerWidth, window.innerHeight);
    cams.camera.aspect = window.innerWidth / window.innerHeight;
    cams.camera.updateProjectionMatrix();
  };

  hud.onDrop = () => {
    // The lane draw and the computer racers' plans come from the seed, so the marble pick can change after the line-up shows.
    load(phase === 'over' ? randomSeed() : race.setup.seed);
    phase = 'racing';
    stage.setLabels(true);
    hud.hideCard();
  };
  const nextCamera = (): void => {
    cams.next();
    hud.camera(CAMERA_NAMES[cams.mode]);
  };
  hud.onCamera = nextCamera;
  const press = (slot: number): void => {
    if (phase === 'racing' && !frozen && race.statusOf(choice.marble) === 'racing') race.press(choice.marble, slot);
  };
  hud.onBoost = press;
  hud.onPick = () => stage.setMine(choice.marble);
  const setUp = (): void => {
    phase = 'ready';
    load(randomSeed());
    hud.showSetup(track.name, choice);
  };
  /** One line for each boost: when it went, and how it turned out. */
  const notes = (): string[] => choice.boosts.map((id, slot) => {
    const mine = (type: string) => race.events.find((e) => e.type === type && e.racer === choice.marble && e.value === slot);
    const used = mine('boost_used');
    const name = hud.nameOf(id);
    if (!used) return `${name}: never used`;
    return `${name} at ${clockText(used.t)}: ${mine('boost_wasted') ? 'wasted' : 'it kicked in'}`;
  });
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'c' || e.key === 'C') nextCamera();
    if (e.key === '1' || e.key === '2') press(Number(e.key) - 1);
  });

  resize();
  load(params.has('seed') ? Number(params.get('seed')) : randomSeed());
  if (params.has('cam')) cams.set(params.get('cam') as CameraMode);
  hud.camera(CAMERA_NAMES[cams.mode]);
  hud.showSetup(track.name, choice);

  /** Runs the physics just far enough to cover the moment on screen. */
  const advance = (dt: number): void => {
    seconds += dt;
    while (!race.done && race.time < seconds) {
      bots.act(race);
      race.step();
    }
    stage.show(race, seconds);
    stage.setGate(Math.min(1, seconds / GATE_SECONDS));
    race.results().forEach((r) => stage.hideMarble(r.racer, r.status === 'out'));
  };

  const follow = (dt: number): void => {
    const order = race.standings();
    const star = cams.mode === 'pack' ? order[0]! : choice.marble;
    cams.update(dt, {
      order,
      star,
      heading: race.headingOf(star),
      finishHeading: track.checkpoints[track.checkpoints.length - 1]!.ring.t,
      bowl: race.inBowl(star) || (cams.mode === 'pack' && race.inBowl(order[1]!)),
      starHome: race.statusOf(star) !== 'racing',
    });
  };

  if (params.has('at')) {
    hud.onDrop();
    frozen = true;
    const until = Number(params.get('at'));
    while (seconds < until && !race!.done) {
      advance(1 / 60);
      follow(1 / 60);
    }
  }

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (phase === 'racing' && !frozen) advance(dt);
    else stage.show(race, seconds);
    if (phase === 'racing' && race.done) {
      phase = 'over';
      hud.showResults(race.results(), choice.marble, notes(), setUp);
    }
    const results = race.results();
    if (phase === 'ready') cams.lineUp();
    else if (!frozen) follow(dt);
    stage.lightAt(cams.lookingAt);
    hud.showBoosts(race.boosts(choice.marble), phase === 'racing' && race.statusOf(choice.marble) === 'racing');
    hud.update(results, phase === 'over' ? race.time : seconds, phase);
    stage.renderer.render(stage.scene, cams.camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Lets the browser check compare this race with the same one in Node.
  Object.assign(window, { marbleRun: { fingerprint: () => race.recording?.hash(), state: () => ({ phase, seconds, done: race.done }) } });
}

const app = document.querySelector<HTMLElement>('#app')!;
start(app).catch((error: unknown) => {
  const p = document.createElement('p');
  p.className = 'sorry';
  p.textContent = `The race couldn't start: ${error instanceof Error ? error.message : String(error)}`;
  app.replaceChildren(p);
});
