/**
 * What the three display parts promise each other. `main.ts` owns the race and passes plain state to both sides:
 * `view/` draws cameras and windows, `ui/` draws words and buttons. Neither imports the other.
 */
import type { V3 } from '../sim/dmath.ts';
import type { BoostView, Result } from '../sim/race.ts';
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
  /** A boost is running right now. */
  boosting: boolean;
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
  /** Index into the marble list, which is also the racer index. */
  marble: number;
  boosts: string[];
}

/** A boost button's state, plus whether a finished boost did nothing. */
export type ButtonView = BoostView & { wasted: boolean };

export interface HudState {
  phase: Phase;
  seconds: number;
  results: Result[];
  /** Seconds behind the leader, by racer. */
  gaps: number[];
  /** Each player's buttons, in the order of `players`. Null once that player has finished. */
  boosts: (ButtonView[] | null)[];
  windows: WindowFrame[];
  cameraName: string;
  /** Whole seconds left before the drop, or null. */
  countdown: number | null;
}

/** One boost a player used or didn't, for the results card. */
export interface BoostNote {
  boost: string;
  at: number | null;
  wasted: boolean;
}

export interface FinalCard {
  results: Result[];
  players: Player[];
  notes: BoostNote[][];
  /** First to second, in seconds. Null if fewer than two finished. */
  margin: number | null;
}

/** ui/hud.ts exports `class Hud implements HudApi`, built with (host, marbles, playable boosts, actions). */
export interface HudApi {
  update(state: HudState): void;
  /** Opens the setup card. The HUD edits `players` in place, adding or removing the second one. */
  showSetup(trackName: string, players: Player[]): void;
  hideCard(): void;
  /** The photo finish: null hides it. `margin` stays null until it is time to show the gap. */
  showPhoto(photo: { names: [string, string]; margin: number | null } | null): void;
  showResults(card: FinalCard): void;
}

/** What the HUD asks the game to do. */
export interface HudActions {
  drop(): void;
  /** Same picks, new race. */
  again(): void;
  /** Back to the setup card. */
  change(): void;
  /** Player 0 or 1, slot 0 or 1. */
  boost(player: number, slot: number): void;
  /** The setup card changed who is playing or what. */
  picked(): void;
  nextCamera(): void;
  cycleLayout(): void;
  swap(index: number): void;
  skipPhoto(): void;
}
