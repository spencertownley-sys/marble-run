/**
 * One race as people experience it: countdown, race, photo finish, over. No display code, so tests can play it in Node.
 * It decides how fast time runs on screen. It never changes what happens in the race.
 */
import type { Rapier } from '../sim/marble.ts';
import type { GameData } from '../sim/data.ts';
import { Race } from '../sim/race.ts';
import type { RaceEvent } from '../sim/recorder.ts';
import type { Track } from '../sim/track.ts';
import type { Phase, Player } from './contract.ts';

const COUNTDOWN = 3;
/** World meters before the line where we look ahead for a photo finish. About 0.4 seconds at racing speed. */
const LOOK_AHEAD = 2.6;
const SLOW = 0.12;
/** After both are over the line: a held breath, then the gap, then back to the race. */
const BEFORE_GAP = 0.8;
const AFTER_GAP = 2.4;
const SKIP_AFTER = 1;

export class Session {
  phase: Phase = 'setup';
  /** Race clock, which runs slow during a photo finish. */
  seconds = 0;
  race!: Race;
  /** The two racers in the photo finish, while it plays. */
  photo: [number, number] | null = null;
  players: Player[];
  /** Takes effect at the next load. */
  track: Track;
  private readonly R: Rapier;
  /** The marbles in it are the field. Takes effect at the next load. */
  data: GameData;
  private before = COUNTDOWN;
  private looked = false;
  /** Real seconds since the photo finish began, and since both marbles were over the line. */
  private photoFor = 0;
  private heldFor = 0;
  private seen = 0;
  /** The longest look ahead so far, in race seconds. */
  lookedFor = 0;

  constructor(R: Rapier, data: GameData, track: Track, players: Player[]) {
    this.R = R;
    this.data = data;
    this.track = track;
    this.players = players;
  }

  /** Lines up a new race. */
  load(seed: number): void {
    this.race?.dispose();
    const racers = this.data.marbles.map((m) => ({ name: m.name, marble: m.id }));
    this.race = new Race(this.R, this.data, this.track, { seed, racers, record: true });
    this.phase = 'setup';
    this.seconds = this.seen = 0;
    this.photo = null;
    this.looked = false;
  }

  /** Starts the countdown. The picks may have changed since the line-up, so the race is set up again with the same seed. */
  drop(seed = this.race.setup.seed): void {
    this.load(seed);
    this.before = COUNTDOWN;
    this.phase = 'countdown';
  }

  get countdown(): number | null {
    return this.phase === 'countdown' ? Math.max(1, Math.ceil(this.before)) : null;
  }

  /** Moves everything on by `dt` real seconds. */
  advance(dt: number): void {
    if (this.phase === 'countdown') {
      this.before -= dt;
      if (this.before > 0) return;
      this.phase = 'racing';
      return;
    }
    if (this.phase === 'photo') this.advancePhoto(dt);
    else if (this.phase === 'racing') this.run(dt);
    if (this.phase === 'racing' && this.race.done) this.phase = 'over';
  }

  /** The gap once it is time to show it. */
  get photoMargin(): number | null {
    return this.photo && this.heldFor >= BEFORE_GAP ? this.margin : null;
  }

  /** First to second, in seconds. */
  get margin(): number | null {
    const [a, b] = this.race.results();
    return a?.seconds == null || b?.seconds == null ? null : b.seconds - a.seconds;
  }

  skipPhoto(): void {
    if (this.phase === 'photo' && this.photoFor >= SKIP_AFTER) this.endPhoto();
  }

  /** What happened since the last time this was asked. */
  newEvents(): RaceEvent[] {
    const fresh = this.race.events.slice(this.seen);
    this.seen = this.race.events.length;
    return fresh;
  }

  /** Runs the physics just far enough to cover the moment on screen. */
  private run(dt: number): void {
    this.seconds += dt;
    while (!this.race.done && this.race.time < this.seconds) {
      this.race.step();
      if (!this.looked && this.race.progressOf(this.race.standings()[0]!) > this.track.finishS - LOOK_AHEAD) {
        this.looked = true;
        this.lookAhead();
        if (this.photo) {
          // Stop here, so the slow part starts at the same place whatever the frame rate.
          this.seconds = this.race.time;
          return;
        }
      }
    }
  }

  /** Runs a copy of the race to the line. A copy carries on exactly like the real one, so this is never wrong. */
  private lookAhead(): void {
    const copy = this.race.fork();
    const close = this.data.rules.photoFinishSeconds;
    const from = copy.time;
    // Settled once second place is home, or too late to be close. It all runs in one frame, so stop as soon as we can.
    const settled = (): boolean => {
      const [first, second] = copy.results();
      return first!.seconds !== null && (second!.seconds !== null || copy.time > first!.seconds + close);
    };
    while (!copy.done && copy.time < from + 3 && !settled()) copy.step();
    const [a, b] = copy.results();
    const photo = a!.seconds !== null && b!.seconds !== null && b!.seconds - a!.seconds <= close;
    this.lookedFor = Math.max(this.lookedFor, copy.time - from);
    copy.dispose();
    this.photo = photo ? [a!.racer, b!.racer] : null;
    if (photo) {
      this.phase = 'photo';
      this.photoFor = this.heldFor = 0;
    }
  }

  private advancePhoto(dt: number): void {
    this.photoFor += dt;
    if (this.margin === null && !this.race.done) this.run(dt * SLOW);
    else this.heldFor += dt;
    if (this.heldFor >= BEFORE_GAP + AFTER_GAP) this.endPhoto();
  }

  private endPhoto(): void {
    this.photo = null;
    this.phase = 'racing';
  }
}
