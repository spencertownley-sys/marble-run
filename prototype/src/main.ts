import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import './ui/style.css';
import { gameData, trackText } from './game-data.ts';
import { Race } from './sim/race.ts';
import { loadTrack } from './sim/track.ts';
import { Hud } from './ui/hud.ts';
import { CAMERA_NAMES, Cameras, type CameraMode } from './view/cameras.ts';
import { Stage } from './view/stage.ts';

/** For checking the game: ?seed=5 picks the race, ?at=12 freezes it at 12 seconds, ?cam=free picks a camera. */
const params = new URLSearchParams(location.search);
const GATE_SECONDS = 0.18;

async function start(host: HTMLElement): Promise<void> {
  await Promise.all([RAPIER.init(), document.fonts.load('600 40px "Barlow Condensed"')]);
  const track = loadTrack(trackText, gameData);
  const racers = gameData.marbles.map((m) => ({ name: m.name, marble: m.id }));
  const stage = new Stage(host, gameData, track);
  const cams = new Cameras(stage);
  const hud = new Hud(host, gameData.marbles);

  let race: Race;
  let seconds = 0;
  let phase: 'ready' | 'racing' | 'over' = 'ready';
  let frozen = false;

  const load = (seed: number): void => {
    race?.dispose();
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
    if (phase === 'over') load(randomSeed());
    phase = 'racing';
    stage.setLabels(true);
    hud.hideCard();
  };
  const nextCamera = (): void => {
    cams.next();
    hud.camera(CAMERA_NAMES[cams.mode]);
  };
  hud.onCamera = nextCamera;
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'c' || e.key === 'C') nextCamera();
  });

  resize();
  load(params.has('seed') ? Number(params.get('seed')) : randomSeed());
  if (params.has('cam')) cams.set(params.get('cam') as CameraMode);
  hud.camera(CAMERA_NAMES[cams.mode]);
  hud.showStart(track.name);

  /** Runs the physics just far enough to cover the moment on screen. */
  const advance = (dt: number): void => {
    seconds += dt;
    while (!race.done && race.time < seconds) race.step();
    stage.show(race, seconds);
    stage.setGate(Math.min(1, seconds / GATE_SECONDS));
    race.results().forEach((r) => stage.hideMarble(r.racer, r.status === 'out'));
  };

  const follow = (dt: number): void => {
    const order = race.standings();
    cams.update(dt, {
      order,
      heading: race.headingOf(order[0]!),
      finishHeading: track.checkpoints[track.checkpoints.length - 1]!.ring.t,
      bowl: race.inBowl(order[0]!) || race.inBowl(order[1]!),
      leaderHome: race.results()[0]!.seconds !== null,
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
      hud.showResults(race.results(), race.setup.seed, race.leadChanges);
    }
    const results = race.results();
    if (phase === 'ready') cams.lineUp();
    else if (!frozen) follow(dt);
    stage.lightAt(cams.lookingAt);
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
