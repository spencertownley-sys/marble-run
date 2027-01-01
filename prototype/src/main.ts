import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import './ui/style.css';
import type { HudActions, Player, ViewState } from './app/contract.ts';
import { commandOf } from './app/keys.ts';
import { Session } from './app/session.ts';
import { gameData, trackText } from './game-data.ts';
import { boostOf, PLAYABLE } from './sim/boosts.ts';
import { loadTrack } from './sim/track.ts';
import { Hud } from './ui/hud.ts';
import { Broadcast } from './view/broadcast.ts';
import { Stage } from './view/stage.ts';

/**
 * For checking the game: ?seed=5 picks the race, ?at=12 plays to 12 seconds and freezes, ?auto lets the computer
 * press your buttons, ?marble=gecko&boosts=grip,tailwind makes the picks, ?two adds a second player,
 * ?layout=big starts with the main view only.
 */
const params = new URLSearchParams(location.search);
const GATE_SECONDS = 0.18;
/** The longest jump between frames, in seconds. A slow computer drops frames, never race time. A hidden tab pauses. */
const LONGEST_FRAME = 0.25;

const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;

function firstPlayers(): Player[] {
  const marble = Math.max(0, gameData.marbles.findIndex((m) => m.id === params.get('marble')));
  const asked = (params.get('boosts') ?? '').split(',').filter((id) => PLAYABLE.includes(id)).slice(0, 2);
  const players: Player[] = [{ marble, boosts: asked.length === 2 ? asked : ['tailwind', 'grip'] }];
  if (params.has('two')) players.push({ marble: (marble + 3) % gameData.marbles.length, boosts: ['grip', 'bounce_save'] });
  return players;
}

async function start(host: HTMLElement): Promise<void> {
  await Promise.all([RAPIER.init(), document.fonts.load('600 40px "Barlow Condensed"')]);
  const track = loadTrack(trackText, gameData);
  const players = firstPlayers();
  const session = new Session(RAPIER, gameData, track, players, params.has('auto'));
  const stage = new Stage(host, gameData, track);
  const firstSeed = params.has('seed') ? Number(params.get('seed')) : randomSeed();
  const broadcast = new Broadcast(stage, track, firstSeed);
  let frozen = false;
  let cardShown = false;

  const fresh = (): void => {
    stage.setPlayers(players.map((p) => p.marble));
    stage.setGate(0);
    gameData.marbles.forEach((_, i) => stage.hideMarble(i, false));
    broadcast.reset(session.race.setup.seed);
    cardShown = false;
  };
  const actions: HudActions = {
    drop: () => {
      session.drop();
      fresh();
      hud.hideCard();
    },
    again: () => {
      session.drop(randomSeed());
      fresh();
      hud.hideCard();
    },
    change: () => {
      session.load(randomSeed());
      fresh();
      hud.showSetup(track.name, players);
    },
    boost: (player, slot) => {
      if (!frozen) session.press(player, slot);
    },
    picked: () => stage.setPlayers(players.map((p) => p.marble)),
    nextCamera: () => broadcast.next(),
    cycleLayout: () => broadcast.cycleLayout(),
    swap: (i) => broadcast.swap(i),
    skipPhoto: () => session.skipPhoto(),
  };
  const hud = new Hud(host, gameData.marbles, PLAYABLE.map((id) => boostOf(gameData, id)), actions);

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const command = commandOf(e);
    if (command === 'camera') actions.nextCamera();
    else if (command === 'layout') actions.cycleLayout();
    else if (command === 'skip') actions.skipPhoto();
    else if (command) actions.boost(...command.boost);
  });
  const resize = (): void => {
    stage.renderer.setSize(window.innerWidth, window.innerHeight);
    broadcast.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
  };
  window.addEventListener('resize', resize);

  const view = (dt: number): ViewState => {
    const { race } = session;
    return {
      phase: session.phase,
      seconds: session.seconds,
      dt,
      order: race.standings(),
      racers: gameData.marbles.map((_, i) => ({
        speed: race.speedOf(i),
        progress: race.progressOf(i),
        heading: race.headingOf(i),
        inBowl: race.inBowl(i),
        racing: race.statusOf(i) === 'racing',
        gap: race.gapSeconds(i),
        boosting: race.slots(i).some((s) => s.left > 0),
      })),
      players: players.map((p) => p.marble),
      events: session.newEvents(),
      photo: session.photo,
    };
  };
  /** Moves the race, the marbles and the cameras on together. */
  const advance = (dt: number): void => {
    session.advance(dt);
    const { race, phase, seconds } = session;
    // Once the race is over, hold the last moment the physics reached.
    stage.show(race, Math.min(seconds, race.time));
    stage.setLabels(phase !== 'setup');
    stage.setGate(phase === 'setup' || phase === 'countdown' ? 0 : Math.min(1, seconds / GATE_SECONDS));
    race.results().forEach((r) => stage.hideMarble(r.racer, r.status === 'out'));
    broadcast.update(view(dt));
  };
  const showWords = (): void => {
    const { race, phase, photo } = session;
    const results = race.results();
    hud.update({
      phase,
      seconds: phase === 'over' ? race.time : session.seconds,
      results,
      gaps: gameData.marbles.map((_, i) => race.gapSeconds(i)),
      boosts: players.map((_, i) => session.buttons(i)),
      windows: broadcast.windows,
      cameraName: broadcast.mainName,
      countdown: session.countdown,
    });
    const name = (i: number): string => gameData.marbles[i]!.name;
    hud.showPhoto(photo && { names: [name(photo[0]), name(photo[1])], margin: session.photoMargin });
    if (phase === 'over' && !cardShown) {
      cardShown = true;
      hud.showResults({ results, players, notes: players.map((_, i) => session.notes(i)), margin: session.margin });
    }
  };

  resize();
  session.load(firstSeed);
  fresh();
  hud.showSetup(track.name, players);
  if (params.get('layout') === 'big') broadcast.cycleLayout();

  if (params.has('at')) {
    actions.drop();
    const until = Number(params.get('at'));
    while (session.phase !== 'over' && (session.phase === 'countdown' || session.seconds < until)) advance(1 / 60);
    frozen = session.phase !== 'over';
  }

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, LONGEST_FRAME);
    last = now;
    if (!frozen) advance(dt);
    showWords();
    broadcast.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Lets the browser check compare this race with the same one in Node.
  Object.assign(window, {
    marbleRun: {
      fingerprint: () => session.race.recording?.hash(),
      state: () => ({ phase: session.phase, seconds: session.seconds, done: session.race.done }),
      tick: (dt: number) => advance(dt),
    },
  });
}

const app = document.querySelector<HTMLElement>('#app')!;
start(app).catch((error: unknown) => {
  const p = document.createElement('p');
  p.className = 'sorry';
  p.textContent = `The race couldn't start: ${error instanceof Error ? error.message : String(error)}`;
  app.replaceChildren(p);
});
