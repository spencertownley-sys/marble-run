/**
 * What the three display parts promise each other. `main.ts` owns the race and passes plain state to both sides:
 * `view/` draws cameras and windows, `ui/` draws words and buttons. Neither imports the other.
 */
import type { MarbleDef } from '../sim/data.ts';
import type { V3 } from '../sim/dmath.ts';
import type { Result } from '../sim/race.ts';
import type { RaceEvent } from '../sim/recorder.ts';

export type Phase = 'setup' | 'countdown' | 'racing' | 'photo' | 'over';
/** Broadcast: main plus two small windows. Big: main only. */
export type Layout = 'broadcast' | 'big';

/** One racer as the cameras see it. */
export interface RacerView {
  speed: number;
  /** Distance along the track, in world meters. */
  progress: number;
  /** Way the track runs under it. */
  heading: V3;
  inBowl: boolean;
  racing: boolean;
  /** Seconds behind the leader. */
  gap: number;
}

/** Everything a camera may use. Positions come from the stage's own marbles. */
export interface ViewState {
  phase: Phase;
  /** Race clock. */
  seconds: number;
  /** Real seconds since the last frame, even in slow motion. */
  dt: number;
  /** Racer indexes, first to last. */
  order: number[];
  racers: RacerView[];
  /** The one or two racers people are playing. Empty when nobody is. */
  players: number[];
  /** Events since the last frame. */
  events: RaceEvent[];
  /** The two racers in a photo finish, while it plays. */
  photo: [number, number] | null;
}

/** A small window, in CSS pixels from the top left. `index` is what you pass to swap(). */
export interface WindowFrame {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** view/broadcast.ts exports `class Broadcast implements BroadcastApi`, built with (stage, track, seed). */
export interface BroadcastApi {
  /** Name of the main shot, for the corner of the screen. */
  readonly mainName: string;
  readonly layout: Layout;
  /** Empty in the big layout and before the race. */
  readonly windows: WindowFrame[];
  resize(width: number, height: number, pixelRatio: number): void;
  /** A new race: forget everything. Same seed, same camera choices. */
  reset(seed: number): void;
  /** The player asked for the next camera. Their choice holds for 6 seconds, then the director takes over again. */
  next(): void;
  /** Does nothing with two players: each needs a window. */
  cycleLayout(): void;
  /** Puts a small window's shot on the main view, and the main shot in the window. */
  swap(index: number): void;
  update(state: ViewState): void;
  /** Draws the main view, then the small windows. */
  render(): void;
}

/** A person at the keyboard. */
export interface Player {
  /** On the picker, the place of their marble among all there are. In a race, its place in the field. */
  marble: number;
}

export interface HudState {
  phase: Phase;
  seconds: number;
  results: Result[];
  /** Seconds behind the leader, by racer. */
  gaps: number[];
  windows: WindowFrame[];
  cameraName: string;
  /** Whole seconds left before the drop, or null. */
  countdown: number | null;
}

/** A track seen from straight above, in centimeters, ready to draw. */
export interface Outline {
  /** Each run of channel, as points along its middle. */
  runs: [number, number][][];
  bowls: { x: number; y: number; r: number }[];
  pegs: [number, number][];
  spinners: [number, number][];
  /** Left, top, width, height. */
  box: [number, number, number, number];
}

/** A track on the picker. */
export interface LevelCard {
  id: string;
  name: string;
  about: string;
  /** How long a typical marble takes, or null until it has been raced. */
  seconds: number | null;
  tier: string;
  /** Made by the player. */
  own: boolean;
  /** Why it can't be raced yet, or null. */
  problem: string | null;
  /** A free build that isn't joined up yet. Nothing is wrong with it. */
  unfinished: boolean;
  /** One of the player's own that no longer opens at all. */
  broken: boolean;
  /** One to five dots each. They line up with the marbles' stats. */
  traits: { name: string; dots: number }[];
  outline: Outline;
}

export interface FinalCard {
  trackName: string;
  /** The player built this track, so offer to change it. */
  own: boolean;
  results: Result[];
  players: Player[];
  /** First to second, in seconds. Null if fewer than two finished. */
  margin: number | null;
}

/** ui/hud.ts exports `class Hud implements HudApi`, built with (host, marbles, actions). */
export interface HudApi {
  update(state: HudState): void;
  showHome(): void;
  /** Who is racing next, and which of them people are playing. */
  setField(marbles: MarbleDef[], players: Player[]): void;
  /** Pick a track and a marble. The HUD edits `players` in place, adding or removing the second one. */
  showPick(levels: LevelCard[], current: string, marbles: MarbleDef[], players: Player[]): void;
  /** Snap together or free build? */
  showBuildChoice(): void;
  /** The player's own marbles, and a way to start another. */
  showMarbles(own: MarbleDef[], keeps: boolean): void;
  /** Design a marble. `fresh` is one that hasn't been saved before. */
  showDesign(marble: MarbleDef, fresh: boolean): void;
  showPause(own: boolean): void;
  /** The player's own tracks, and ways to start another. `keeps` is false if this browser won't save them. */
  showTracks(own: LevelCard[], levels: LevelCard[], keeps: boolean): void;
  hideCard(): void;
  /** One line at the bottom of the card that is open. */
  say(text: string): void;
  /** The photo finish: null hides it. `margin` stays null until it is time to show the gap. */
  showPhoto(photo: { names: [string, string]; margin: number | null } | null): void;
  showResults(card: FinalCard): void;
}

/** What the HUD asks the game to do. */
export interface HudActions {
  home(): void;
  /** Opens the picker. */
  pick(): void;
  /** Opens the player's marbles, or a new design if they have none yet. */
  marbles(): void;
  /** Opens the designer on one of the player's marbles. Null starts a new one, for the player who asked. */
  design(id: string | null, player?: number): void;
  /** Keeps a design and puts it in the player's hand. */
  saveMarble(marble: MarbleDef): void;
  /** Back to where the designer was opened from. */
  leaveDesign(): void;
  removeMarble(id: string): void;
  /** The picker chose a track. */
  level(id: string): void;
  drop(): void;
  /** Same picks, new race. */
  again(): void;
  /** The same race from the start. */
  restart(): void;
  pause(): void;
  resume(): void;
  nextCamera(): void;
  cycleLayout(): void;
  swap(index: number): void;
  skipPhoto(): void;
  /** Opens the player's tracks, or the builder if they have none yet. */
  tracks(): void;
  /** Opens the builder on one of the player's tracks. Null starts a new one. */
  build(id: string | null): void;
  /** Starts a new track, snapped together or built freely. */
  buildNew(kind: 'snap' | 'free'): void;
  /** Opens the builder on a copy of any track. */
  copy(id: string): void;
  /** Opens the builder on the track that was just raced. */
  editCurrent(): void;
  remove(id: string): void;
  saveFile(id: string): void;
  openFile(file: File): void;
}

/** What the builder shows. */
export interface BuilderState {
  name: string;
  piece: string;
  /** Counting from 1. */
  at: number;
  count: number;
  canTurn: boolean;
  canRemove: boolean;
  /** What longer and shorter do to this piece. */
  sizeWord: 'length' | 'size' | 'rows' | null;
  canUndo: boolean;
  canRedo: boolean;
  full: boolean;
  /** One short reason, or null. */
  problem: string | null;
  /** The track can't be raced until the problem is fixed. */
  blocked: boolean;
  checking: boolean;
  seconds: number | null;
  tier: string | null;
  testing: boolean;
  /** False if this browser won't keep tracks. */
  keeps: boolean;
  /** Free building only, or null. */
  free: {
    /** What to do next, when nothing is wrong. */
    todo: string | null;
    /** Name of the kit piece in hand. */
    holding: string | null;
    canBend: boolean;
    canCut: boolean;
    canJoin: boolean;
  } | null;
}

export interface KitView {
  name: string;
  kit: { id: string; name: string; outline: Outline; color: string }[];
}

export interface BuilderActions {
  add(kit: string): void;
  remove(): void;
  /** Free building: spin on the spot, raise or lower, bend a curve further, let go of what comes before, and close a gap. */
  spin(way: 1 | -1): void;
  raise(way: 1 | -1): void;
  bend(way: 1 | -1): void;
  cut(): void;
  join(): void;
  /** Takes a snapped track into free building. */
  free(): void;
  turn(): void;
  tilt(way: 1 | -1): void;
  stretch(way: 1 | -1): void;
  step(by: 1 | -1): void;
  undo(): void;
  redo(): void;
  clear(): void;
  rename(name: string): void;
  test(): void;
  race(): void;
  saveFile(): void;
  leave(): void;
}
