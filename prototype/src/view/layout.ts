/** Where the small windows go, and when to give them up. */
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

const TOO_SLOW = 0.022;
const WATCH_FOR = 2;
/** A gap this long is a hidden tab or a stall, not a slow computer. */
const NOT_A_FRAME = 0.25;

/** Gives up small windows, one at a time, when frames stay slow. The race itself never slows down. */
export class Budget {
  allowed = 2;
  private time = 0;
  private frames = 0;

  reset(): void {
    this.allowed = 2;
    this.time = this.frames = 0;
  }

  /** Call once for each frame of the race. */
  watch(dt: number): void {
    if (dt > NOT_A_FRAME || dt <= 0) return;
    this.time += dt;
    this.frames++;
    if (this.time < WATCH_FOR) return;
    if (this.time / this.frames > TOO_SLOW && this.allowed > 0) this.allowed--;
    this.time = this.frames = 0;
  }
}
