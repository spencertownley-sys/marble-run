/** The one record of a race. Every screen, replay and check reads this, never the physics. */

export type EventType = 'drop' | 'boost_used' | 'boost_wasted' | 'lead_change' | 'checkpoint' | 'stuck' | 'reset' | 'out' | 'finish' | 'dead_heat';

export interface RaceEvent {
  t: number;
  type: EventType;
  racer: number;
  value: number;
}

/** Numbers stored per moving thing: position then rotation. */
export const STRIDE = 7;

export class Recording {
  readonly bodies: number;
  readonly stepsPerSecond: number;
  frames = 0;
  private data = new Float32Array(1 << 16);

  constructor(bodies: number, stepsPerSecond: number) {
    this.bodies = bodies;
    this.stepsPerSecond = stepsPerSecond;
  }

  push(values: ArrayLike<number>): void {
    const at = this.frames * this.bodies * STRIDE;
    if (at + values.length > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data.set(values, at);
    this.frames++;
  }

  get seconds(): number {
    return Math.max(0, this.frames - 1) / this.stepsPerSecond;
  }

  /** Copies the pose of one body at a moment into `out`, blending between steps. */
  pose(body: number, seconds: number, out: number[]): void {
    const f = Math.min(Math.max(seconds * this.stepsPerSecond, 0), Math.max(0, this.frames - 1));
    const i = Math.floor(f);
    const j = Math.min(i + 1, this.frames - 1);
    const u = f - i;
    const a = (i * this.bodies + body) * STRIDE;
    const b = (j * this.bodies + body) * STRIDE;
    let dot = 0;
    for (let k = 3; k < 7; k++) dot += this.data[a + k]! * this.data[b + k]!;
    const sign = dot < 0 ? -1 : 1;
    for (let k = 0; k < STRIDE; k++) {
      const to = k < 3 ? this.data[b + k]! : this.data[b + k]! * sign;
      out[k] = this.data[a + k]! + (to - this.data[a + k]!) * u;
    }
  }

  /** A short fingerprint of every number in the recording. */
  hash(): string {
    const bytes = new Uint32Array(this.data.buffer, 0, this.frames * this.bodies * STRIDE);
    let h1 = 0x811c9dc5;
    let h2 = 0x1b873593;
    for (const w of bytes) {
      h1 = Math.imul(h1 ^ w, 0x01000193);
      h2 = Math.imul(h2 ^ (w + h1), 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }
}
