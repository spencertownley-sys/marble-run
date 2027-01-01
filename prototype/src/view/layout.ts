/** Where the small windows go, and when to give them up. */
import type { Layout } from '../app/contract.ts';
import type { Covered } from './scout.ts';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const GAP = 10;
const MARGIN = 20;
/** Room under the windows for the camera name. */
const NAME_STRIP = 50;
/** Boost buttons sit in this strip on the left. */
const BUTTON_STRIP = 90;

/** Windows side by side along the bottom right, in CSS pixels from the top left. */
export function windowBoxes(width: number, height: number, count: number): Box[] {
  if (count === 0) return [];
  const w = Math.round(Math.min(360, Math.max(width * 0.21, 150), (width - MARGIN * 2 - GAP) / 2));
  const h = Math.round((w * 9) / 16);
  const left = width - MARGIN - count * w - (count - 1) * GAP;
  // On a narrow screen they reach the boost buttons, so they move up.
  const bottom = height - (left < width * 0.5 ? BUTTON_STRIP : NAME_STRIP) - 6;
  return Array.from({ length: count }, (_, i) => ({ x: left + i * (w + GAP), y: bottom - h, width: w, height: h }));
}

/** The part of the main picture the windows hide. */
export function coveredBy(boxes: Box[], width: number, height: number): Covered[] {
  const [first] = boxes;
  const last = boxes[boxes.length - 1];
  if (!first || !last) return [];
  return [{
    left: (first.x / width) * 2 - 1, right: ((last.x + last.width) / width) * 2 - 1,
    top: 1 - (first.y / height) * 2, bottom: 1 - ((first.y + first.height) / height) * 2,
  }];
}

/** Roughly where the HUD's standings and boost buttons sit, as shares of the screen's height. */
export function coveredByHud(width: number, height: number, players: number): Covered[] {
  const across = (share: number): number => Math.min(1, ((share * height) / width) * 2 - 1);
  const out = [{ left: -1, right: across(0.38), top: 1, bottom: 0.24 }];
  if (players > 0) out.push({ left: -1, right: across(0.6), top: players > 1 ? -0.38 : -0.74, bottom: -1 });
  return out;
}

/** How many small windows to run. With two players the windows are how each keeps sight of their marble, so both stay. */
export function windowsFor(layout: Layout, allowed: number, players: number): number {
  if (players > 1) return 2;
  return layout === 'big' ? 0 : allowed;
}

/** Average seconds per frame. Past the first we try a softer picture. Past the second, windows go. */
const COULD_BE_SMOOTHER = 0.022;
const TOO_SLOW = 0.038;
/** A softer picture must save this much of each frame, or the screen itself is the limit and we put it back. */
const WORTH_IT = 0.9;
const SHARPNESS = [2, 1.5, 1];
const WATCH_FOR = 2;
/** A gap this long is a hidden tab or a stall, not a slow computer. */
const NOT_A_FRAME = 0.25;

/**
 * Keeps the picture moving on a slow computer: first fewer pixels, then fewer windows. The race itself never slows down.
 * What it learns lasts from race to race.
 */
export class Budget {
  allowed = 2;
  /** Pixels drawn for each CSS pixel. */
  ratio: number;
  private time = 0;
  private frames = 0;
  /** The last try at a softer picture, until we know if it helped. */
  private trial: { ratio: number; frame: number } | null = null;
  private softerHelps = true;

  constructor(pixelRatio: number) {
    this.ratio = Math.min(pixelRatio, SHARPNESS[0]!);
  }

  /** A different screen or zoom: start again. */
  screen(pixelRatio: number): void {
    this.ratio = Math.min(pixelRatio, SHARPNESS[0]!);
    this.trial = null;
    this.softerHelps = true;
    this.restart();
  }

  /** A new race: don't count the frames in between. */
  restart(): void {
    this.time = this.frames = 0;
  }

  /** Call once for each frame of the race. */
  watch(dt: number): void {
    if (dt > NOT_A_FRAME || dt <= 0) return;
    this.time += dt;
    this.frames++;
    if (this.time < WATCH_FOR) return;
    const frame = this.time / this.frames;
    this.restart();
    if (this.trial && frame > this.trial.frame * WORTH_IT) {
      this.ratio = this.trial.ratio;
      this.softerHelps = false;
    }
    this.trial = null;
    if (frame <= COULD_BE_SMOOTHER) return;
    const softer = SHARPNESS.find((r) => r < this.ratio);
    if (this.softerHelps && softer !== undefined) {
      this.trial = { ratio: this.ratio, frame };
      this.ratio = softer;
    } else if (frame > TOO_SLOW && this.allowed > 0) {
      this.allowed--;
    }
  }
}
