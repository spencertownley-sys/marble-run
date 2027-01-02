import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import './ui/style.css';
import type { HudActions, Layout, LevelCard, Player, ViewState } from './app/contract.ts';
import { Draft } from './app/draft.ts';
import { FreeDraft } from './app/free.ts';
import { openMaking } from './app/open.ts';
import { commandOf } from './app/keys.ts';
import { levelOf } from './app/levels.ts';
import { blankMarble, lineUp, newMarbleId, readMarble, writeMarble } from './app/marbles.ts';
import { Session } from './app/session.ts';
import { Shelf } from './app/shelf.ts';
import { gameData, levelFiles } from './game-data.ts';
import type { MarbleDef } from './sim/data.ts';
import { loadTrack, TrackError, type Track } from './sim/track.ts';
import { ignoreHeldButtons } from './ui/dom.ts';
import { Hud } from './ui/hud.ts';
import { Broadcast } from './view/broadcast.ts';
import { Stage } from './view/stage.ts';
import { Workshop } from './workshop.ts';

/**
 * For checking the game: ?seed=5 picks the race, ?level=kitchen-table picks the track, ?at=12 plays to 12 seconds and
 * freezes, ?marble=gecko makes the pick, ?two adds a second player, ?layout=big starts with the main view only.
 */
const params = new URLSearchParams(location.search);
const GATE_SECONDS = 0.18;
/** The longest jump between frames, in seconds. A slow computer drops frames, never race time. A hidden tab pauses. */
const LONGEST_FRAME = 0.25;
/** Behind the menus, a finished race stays up this long before the next one. */
const DEMO_REST = 4;
const MAX_FILE = 1_000_000;

/** Menu: a demo race plays behind a card. Race and paused: the player's own. Build: the track builder. */
type Mode = 'menu' | 'race' | 'paused' | 'build';

const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;

function firstPlayers(): Player[] {
  const marble = Math.max(0, gameData.marbles.findIndex((m) => m.id === params.get('marble')));
  const players: Player[] = [{ marble }];
  if (params.has('two')) players.push({ marble: (marble + 3) % gameData.marbles.length });
  return players;
}

function download(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'track'}.mrtrack`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

async function start(host: HTMLElement): Promise<void> {
  await Promise.all([RAPIER.init(), document.fonts.load('600 40px "Barlow Condensed"')]);
  const shelf = new Shelf();
  const marbleShelf = new Shelf(undefined, 'marbles');
  const starters = gameData.marbles;
  const ownMarbles = (): MarbleDef[] => marbleShelf.tracks.flatMap((k) => readMarble(k.id, k.text) ?? []);
  const builtIn = levelFiles.flatMap((f) => levelOf(f.id, f.text, false, gameData) ?? []);
  /** The levels small enough for a player to build on. The house is not. */
  const copyable = builtIn.filter((l) => Draft.open(l.id, levelFiles.find((f) => f.id === l.id)!.text, gameData).lay(gameData).problem === null);
  const ownLevels = (): LevelCard[] => shelf.tracks.flatMap((t) => levelOf(t.id, t.text, true, gameData) ?? []);
  const textOf = (id: string): string | undefined => levelFiles.find((f) => f.id === id)?.text ?? shelf.get(id)?.text;
  const isOwn = (id: string): boolean => shelf.get(id) !== undefined;

  /** Everything on the picker. The starters come first. People's picks point into it. */
  let roster = [...starters, ...ownMarbles()];
  const people = firstPlayers();
  /** Reads the player's marbles again, and keeps everyone's pick on the same marble. */
  const reread = (): void => {
    const had = people.map((p) => roster[p.marble]!.id);
    roster = [...starters, ...ownMarbles()];
    const taken = new Set(had.map((id) => roster.findIndex((m) => m.id === id)));
    people.forEach((p, i) => {
      const at = roster.findIndex((m) => m.id === had[i]);
      p.marble = at >= 0 ? at : starters.findIndex((_, k) => !taken.has(k));
      taken.add(p.marble);
    });
  };
  /** Who the design on screen is for, and whether it was opened from the picker. */
  let designing = { player: 0, fromPicker: false, open: false };
  const nobody: Player[] = [];
  let mode: Mode = 'menu';
  let level = builtIn.find((l) => l.id === params.get('level'))?.id ?? builtIn[0]!.id;
  let layout: Layout = params.get('layout') === 'big' ? 'big' : 'broadcast';
  let frozen = false;
  let cardShown = false;
  let rest = 0;
  /** The level the stage, the cameras and the session are set up for, and its file, which changes when it is edited. */
  let loaded = { id: '', text: '' };
  let track!: Track;
  let session!: Session;
  let broadcast!: Broadcast;
  const stage = new Stage(host, gameData);

  const resize = (): void => {
    stage.renderer.setSize(window.innerWidth, window.innerHeight);
    broadcast.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
  };
  /** Sets everything up for a track, if it isn't already. */
  const use = (id: string): void => {
    const text = textOf(id)!;
    if (loaded.id === id && loaded.text === text) return;
    loaded = { id, text };
    track = loadTrack(text, gameData);
    stage.setTrack(track);
    if (session) session.track = track;
    else session = new Session(RAPIER, gameData, track, nobody);
    if (broadcast) broadcast.dispose();
    broadcast = new Broadcast(stage, track, 1);
    resize();
  };
  /** Lines up and drops a race. */
  const drop = (id: string, picks: Player[], seed: number, next: Mode): void => {
    use(id);
    mode = next;
    const { field, racers: players } = lineUp(starters, roster, picks);
    session.players = players;
    session.data = { ...gameData, marbles: field };
    session.drop(seed);
    stage.setField(field);
    hud.setField(field, players);
    broadcast.layout = next === 'menu' ? 'big' : layout;
    stage.setPlayers(players.map((p) => p.marble));
    stage.setGate(0);
    gameData.marbles.forEach((_, i) => stage.hideMarble(i, false));
    broadcast.reset(seed);
    cardShown = false;
    rest = 0;
  };
  const demo = (): void => {
    if (mode === 'menu' && session?.phase !== 'over' && loaded.id !== '') return;
    const at = Math.floor(Math.random() * builtIn.length);
    drop(builtIn[loaded.id === '' ? 0 : at]!.id, nobody, randomSeed(), 'menu');
  };
  const race = (seed: number): void => {
    drop(level, people, seed, 'race');
    hud.hideCard();
  };
  const build = (draft: Draft | FreeDraft, fresh = false): void => {
    mode = 'build';
    hud.hideCard();
    loaded = { id: '', text: '' };
    workshop.start(draft, window.innerWidth / window.innerHeight, fresh);
  };
  const stopBuilding = (): void => {
    if (workshop.open) workshop.close();
  };
  /** Opens a track file as a new track of the player's own. Says what is wrong if it can't. */
  const adopt = (text: string, rename?: string): void => {
    try {
      const draft = openMaking(crypto.randomUUID(), text, gameData);
      draft.name = shelf.freeName(rename ?? draft.name);
      const { track: fits, problem } = draft.lay(gameData);
      if (!fits) throw new TrackError(problem?.say ?? 'That track could not be rebuilt.');
      build(draft);
    } catch (e) {
      hud.say(e instanceof Error ? e.message : 'That file could not be opened.');
    }
  };

  const actions: HudActions = {
    home: () => {
      stopBuilding();
      if (mode !== 'menu') {
        mode = 'paused';
        demo();
      }
      hud.showHome();
    },
    pick: () => {
      stopBuilding();
      if (mode !== 'menu') {
        mode = 'paused';
        demo();
      }
      const levels = [...builtIn, ...ownLevels()];
      if (!levels.some((l) => l.id === level)) level = builtIn[0]!.id;
      reread();
      hud.showPick(levels, level, roster, people);
    },
    marbles: () => {
      const own = ownMarbles();
      if (own.length === 0) actions.design(null);
      else hud.showMarbles(own, marbleShelf.keeps);
    },
    design: (id, player) => {
      designing = { player: player ?? 0, fromPicker: player !== undefined, open: true };
      const was = id === null ? undefined : ownMarbles().find((m) => m.id === id);
      hud.showDesign(was ?? blankMarble(newMarbleId()), !was);
    },
    saveMarble: (marble) => {
      marbleShelf.put({ id: marble.id, name: marble.name, text: writeMarble(marble) });
      designing.open = false;
      reread();
      const at = roster.findIndex((m) => m.id === marble.id);
      if (at >= 0 && !people.some((p) => p.marble === at)) people[designing.player]!.marble = at;
      actions.pick();
    },
    leaveDesign: () => {
      designing.open = false;
      if (designing.fromPicker) actions.pick();
      else actions.home();
    },
    removeMarble: (id) => {
      marbleShelf.remove(id);
      const own = ownMarbles();
      if (own.length) hud.showMarbles(own, marbleShelf.keeps);
      else actions.home();
    },
    level: (id) => { level = id; },
    drop: () => race(params.has('seed') ? Number(params.get('seed')) : randomSeed()),
    again: () => race(randomSeed()),
    restart: () => race(session.race.setup.seed),
    pause: () => {
      if (mode !== 'race' || session.phase === 'over') return;
      mode = 'paused';
      hud.showPause(isOwn(level));
    },
    resume: () => {
      if (mode !== 'paused') return;
      mode = 'race';
      hud.hideCard();
    },
    nextCamera: () => broadcast.next(),
    cycleLayout: () => {
      broadcast.cycleLayout();
      layout = broadcast.layout;
    },
    swap: (i) => broadcast.swap(i),
    skipPhoto: () => session.skipPhoto(),
    tracks: () => {
      const own = ownLevels();
      if (own.length === 0) actions.build(null);
      else hud.showTracks(own, copyable, shelf.keeps);
    },
    build: (id) => {
      const kept = id === null ? undefined : shelf.get(id);
      if (kept) build(openMaking(kept.id, kept.text, gameData));
      else hud.showBuildChoice();
    },
    buildNew: (kind) => build(new (kind === 'free' ? FreeDraft : Draft)(crypto.randomUUID(), shelf.freeName()), true),
    copy: (id) => adopt(textOf(id)!, `My ${builtIn.find((l) => l.id === id)!.name.replace(/^The /, '')}`),
    editCurrent: () => actions.build(level),
    remove: (id) => {
      shelf.remove(id);
      hud.showTracks(ownLevels(), copyable, shelf.keeps);
    },
    saveFile: (id) => {
      const kept = shelf.get(id);
      if (kept) download(kept.name, kept.text);
    },
    openFile: (file) => {
      if (file.size > MAX_FILE) hud.say('That file is too big to be a track.');
      else file.text().then((text) => adopt(text), () => hud.say('That file could not be read.'));
    },
  };
  const hud = new Hud(host, starters, actions);
  const workshop = new Workshop(host, stage, RAPIER, gameData, shelf, {
    race: (id) => {
      level = id;
      actions.pick();
    },
    leave: () => {
      actions.home();
      hud.showTracks(ownLevels(), copyable, shelf.keeps);
    },
    download,
  });

  window.addEventListener('keydown', (e) => {
    // A design is easy to lose, so only Esc leaves it, the same as Cancel.
    if (designing.open) {
      if (e.key === 'Escape' && !e.repeat) actions.leaveDesign();
      return;
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (mode === 'build') {
      // Space on a button that has focus presses it, as everywhere else. The piece buttons would then add a piece, so Space only ever drops.
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) e.target.blur();
      if (workshop.key(e)) e.preventDefault();
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const command = commandOf(e);
    if (command === 'pause') {
      if (mode === 'paused') actions.resume();
      else if (mode === 'menu') actions.home();
      else actions.pause();
    } else if (mode === 'race') {
      if (command === 'camera') actions.nextCamera();
      else if (command === 'layout') actions.cycleLayout();
      else if (command === 'skip') actions.skipPhoto();
    }
  });
  window.addEventListener('resize', resize);
  ignoreHeldButtons();

  const view = (dt: number): ViewState => {
    const { race: r } = session;
    return {
      phase: session.phase,
      seconds: session.seconds,
      dt,
      order: r.standings(),
      racers: gameData.marbles.map((_, i) => ({
        speed: r.speedOf(i),
        progress: r.progressOf(i),
        heading: r.headingOf(i),
        inBowl: r.inBowl(i),
        racing: r.statusOf(i) === 'racing',
        gap: r.gapSeconds(i),
      })),
      players: session.players.map((p) => p.marble),
      events: session.newEvents(),
      photo: session.photo,
    };
  };
  /** Moves the race, the marbles and the cameras on together. */
  const advance = (dt: number): void => {
    session.advance(dt);
    const { race: r, phase, seconds } = session;
    // Once the race is over, hold the last moment the physics reached.
    stage.show(r, Math.min(seconds, r.time));
    stage.setLabels(mode !== 'menu');
    stage.setGate(phase === 'setup' || phase === 'countdown' ? 0 : Math.min(1, seconds / GATE_SECONDS));
    r.results().forEach((x) => stage.hideMarble(x.racer, x.status === 'out'));
    broadcast.update(view(dt));
  };
  const showWords = (): void => {
    const { race: r, phase, photo } = session;
    const results = r.results();
    const menu = mode === 'menu' || mode === 'build';
    hud.update({
      phase: menu ? 'setup' : phase,
      seconds: phase === 'over' ? r.time : session.seconds,
      results,
      gaps: gameData.marbles.map((_, i) => r.gapSeconds(i)),
      windows: menu ? [] : broadcast.windows,
      cameraName: broadcast.mainName,
      countdown: menu ? null : session.countdown,
    });
    const name = (i: number): string => session.data.marbles[i]!.name;
    hud.showPhoto(!menu && mode !== 'paused' && photo ? { names: [name(photo[0]), name(photo[1])], margin: session.photoMargin } : null);
    if (mode === 'race' && phase === 'over' && !cardShown) {
      cardShown = true;
      hud.showResults({ trackName: track.name, own: isOwn(level), results, players: session.players, margin: session.margin });
    }
  };

  demo();
  actions.home();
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
    if (mode === 'build') {
      workshop.frame(dt, window.innerWidth / window.innerHeight);
      showWords();
    } else {
      if (!frozen && mode !== 'paused') advance(dt);
      if (mode === 'menu' && session.phase === 'over' && (rest += dt) > DEMO_REST) demo();
      showWords();
      broadcast.render();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Lets the browser check compare this race with the same one in Node.
  Object.assign(window, {
    marbleRun: {
      fingerprint: () => session.race.recording?.hash(),
      state: () => ({ mode, level, phase: session.phase, seconds: session.seconds, done: session.race.done }),
      bench: () => (workshop.open ? workshop.state : null),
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
