/**
 * What the snap builder and the free builder share: one piece is selected, every change can be undone, and a change no
 * track file could hold is taken back. No display code.
 */
import type { GameData } from '../sim/data.ts';
import type { Track } from '../sim/track.ts';
import { bendPart, canBend, canTurn, LIMITS, sizeWord, stretchPart, tiltPart, turnPart, type Hand, type Part } from './parts.ts';

export interface Problem {
  /** Index into the pieces, gate included. */
  piece: number;
  /** One short reason. */
  say: string;
}

/** A track being made, laid out. */
export interface Laid {
  text: string;
  /** Everything there is, to draw. Null only if a piece can't be laid at all. */
  track: Track | null;
  /** The part that can be raced, from the gate to the finish line. Null until they are joined. */
  course: Track | null;
  problem: Problem | null;
  /** What is left to do before it can be raced, or null. */
  todo: string | null;
}

/** Centimeters from the table to the lowest floor. */
export const ABOVE_TABLE = 2;

export abstract class Making {
  abstract readonly kind: 'snap' | 'free';
  id: string;
  name: string;
  /** The piece that changes apply to. */
  selected = 0;
  /** The room it stands in. */
  protected place = 'tabletop';
  protected abstract readonly hand: Hand;
  /** What test races found, and the pieces they found it for. */
  private found: { parts: string; test: { typicalSeconds: number; leadChanges: number } } | null = null;
  private undos: string[] = [];
  private redos: string[] = [];

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  /** Every piece. The gate is first. */
  abstract get all(): readonly Part[];
  abstract get canRemove(): boolean;
  abstract add(kit: string): void;
  abstract remove(): void;
  abstract clear(): void;
  abstract lay(data: GameData): Laid;
  protected abstract snapshot(): string;
  protected abstract restore(from: string): void;
  /** The pieces a race would use, as text. A measured time holds for as long as these stay the same. */
  protected abstract raced(): string;

  get piece(): Part {
    return this.all[this.selected]!;
  }

  get canUndo(): boolean {
    return this.undos.length > 0;
  }

  get canRedo(): boolean {
    return this.redos.length > 0;
  }

  get full(): boolean {
    return this.all.length >= LIMITS.pieces;
  }

  get canTurn(): boolean {
    return canTurn(this.piece);
  }

  get canBend(): boolean {
    return canBend(this.piece);
  }

  get sizeWord(): 'length' | 'size' | 'rows' | null {
    return sizeWord(this.piece);
  }

  select(i: number): void {
    this.selected = Math.min(this.all.length - 1, Math.max(0, i));
  }

  turn(): void {
    if (this.canTurn) this.edit(() => turnPart(this.piece));
  }

  bend(way: 1 | -1): void {
    this.edit(() => bendPart(this.piece, way, this.hand));
  }

  tilt(way: 1 | -1): void {
    this.edit(() => tiltPart(this.piece, way, this.hand));
  }

  stretch(way: 1 | -1): void {
    this.edit(() => stretchPart(this.piece, way, this.hand));
  }

  rename(name: string): void {
    this.name = name.trim().slice(0, 40) || 'My track';
  }

  undo(): void {
    this.step(this.undos, this.redos);
  }

  redo(): void {
    this.step(this.redos, this.undos);
  }

  /** Keeps what test races found with the track, until its pieces change. */
  measured(seconds: number, leadChanges: number): void {
    this.found = { parts: this.raced(), test: { typicalSeconds: Math.round(seconds * 10) / 10, leadChanges } };
  }

  /** The times saved in a track file. */
  protected remember(text: string, typicalSeconds: number): void {
    const test = (JSON.parse(text) as { test?: { typicalSeconds?: unknown; leadChanges?: unknown } | null }).test;
    const leads = test?.leadChanges;
    if (test?.typicalSeconds === typicalSeconds && typeof leads === 'number' && leads >= 0 && leads < 1000) this.measured(typicalSeconds, leads);
  }

  protected get test(): { test?: { typicalSeconds: number; leadChanges: number } } {
    return this.found?.parts === this.raced() ? { test: this.found.test } : {};
  }

  /**
   * Makes a change and lays the track again. A change that no track file could hold is taken back, and `refused` says why.
   * `laid` is null if nothing changed.
   */
  attempt(act: (d: this) => void, data: GameData): { laid: Laid | null; refused: string | null } {
    const was = { state: this.snapshot(), undos: [...this.undos], redos: [...this.redos], pieces: this.shape() };
    act(this);
    if (this.shape() === was.pieces) return { laid: null, refused: null };
    const laid = this.lay(data);
    if (laid.track) return { laid, refused: null };
    this.restore(was.state);
    this.undos = was.undos;
    this.redos = was.redos;
    return { laid: null, refused: laid.problem!.say };
  }

  /** Everything but what is selected. */
  protected abstract shape(): string;

  protected edit(change: () => void): void {
    const before = this.snapshot();
    change();
    if (this.snapshot() === before) return;
    this.undos.push(before);
    this.redos = [];
  }

  private step(from: string[], to: string[]): void {
    const was = from.pop();
    if (was === undefined) return;
    to.push(this.snapshot());
    this.restore(was);
  }
}
