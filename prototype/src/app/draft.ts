/**
 * Snap building: a start gate, the player's pieces, and a finish line that always sits on the open end. So a draft can
 * be raced at any moment. Positions are never stored. Every change lays the whole track again, and the start is raised
 * until the lowest piece sits on the table. No display code.
 */
import pieceData from '../../../data/pieces.json';
import { findClash } from '../sim/clearance.ts';
import type { GameData } from '../sim/data.ts';
import { cm } from '../sim/pieces.ts';
import { loadTrack, TrackError, type Track } from '../sim/track.ts';
import { Turtle } from '../sim/turtle.ts';
import { ABOVE_TABLE, Making, type Laid, type Problem } from './making.ts';
import { join, kitPiece, LIMITS, partOf, SNAP_HAND, unjoin, type Part } from './parts.ts';

const layAt = (parts: readonly Part[], height: number): Turtle => {
  const t = new Turtle([0, 0, height], 0);
  for (const p of parts) t.add(p.type, p.settings, p);
  return t;
};

/** Lowest and highest floor, in centimeters. */
export function heights(track: Pick<Track, 'sections'>): { low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  for (const s of track.sections) {
    if (s.kind !== 'sweep') continue;
    for (const r of s.rings) {
      const tip = Math.abs(r.right[1]) * r.half;
      low = Math.min(low, (r.c[1] - tip) / cm(1));
      high = Math.max(high, r.c[1] / cm(1));
    }
  }
  return { low, high };
}

export class Draft extends Making {
  readonly kind = 'snap';
  /** Gate first, finish line last. */
  parts: Part[];
  protected readonly hand = SNAP_HAND;

  constructor(id: string, name: string, parts?: Part[]) {
    super(id, name);
    const first = (pieceData.first as string[]).map((k) => partOf(kitPiece(k)));
    this.parts = parts ?? [partOf(pieceData.start), ...first, partOf(pieceData.finish)];
    this.selected = this.parts.length - 2;
  }

  /** Opens any track file, including a built-in level or one from a friend. Throws a TrackError that says what is wrong. */
  static open(id: string, text: string, data: GameData): Draft {
    const track = loadTrack(text, data);
    const draft = new Draft(id, track.name, unjoin(track.pieces.map(partOf)));
    draft.place = track.place;
    draft.remember(text, track.typicalSeconds);
    return draft;
  }

  get all(): readonly Part[] {
    return this.parts;
  }

  /** Never the finish line, since new pieces go after the selected one. */
  override select(i: number): void {
    this.selected = Math.min(this.parts.length - 2, Math.max(0, i));
  }

  /** Adds a kit piece after the selected one, and selects it, so pressing again keeps building. */
  add(kit: string): void {
    if (this.full) return;
    this.edit(() => {
      this.parts.splice(this.selected + 1, 0, partOf(kitPiece(kit)));
      this.selected++;
    });
  }

  /** The gate and the finish line stay. */
  get canRemove(): boolean {
    return this.selected > 0;
  }

  remove(): void {
    if (this.canRemove) this.edit(() => { this.parts.splice(this.selected, 1); this.selected--; });
  }

  clear(): void {
    this.edit(() => {
      this.parts = new Draft('', '').parts;
      this.selected = this.parts.length - 2;
    });
  }

  /** Lays the track, and says the first thing wrong with it. */
  lay(data: GameData): Laid {
    const parts = join(this.parts);
    const write = (height: number): string => JSON.stringify({ ...layAt(parts, height).toTrack(this.name, this.id), place: this.place, ...this.test });
    try {
      const flat = loadTrack(write(0), data);
      const { low, high } = heights(flat);
      const text = write(Math.round((ABOVE_TABLE - low) * 100) / 100);
      const track = loadTrack(text, data);
      return { text, track, course: track, problem: this.problemWith(track, high - low), todo: null };
    } catch (e) {
      if (!(e instanceof TrackError)) throw e;
      return { text: write(0), track: null, course: null, problem: { piece: this.selected, say: e.message }, todo: null };
    }
  }

  private problemWith(track: Track, tall: number): Problem | null {
    const clash = findClash(track);
    if (clash && clash.b === this.parts.length - 1) {
      const fix = clash.a === clash.b - 1 ? `Make piece ${clash.a + 1} steeper or wider, or add another piece.` : 'Change the last piece, or add another.';
      return { piece: clash.b, say: `The finish line runs into piece ${clash.a + 1}. ${fix}` };
    }
    if (clash) return { piece: clash.b, say: `This runs into piece ${clash.a + 1}. Turn it, or take it away.` };
    if (tall > LIMITS.heightCm) return { piece: this.selected, say: 'Too tall for the room. Make something gentler.' };
    if (track.endS > cm(LIMITS.lengthCm)) return { piece: this.selected, say: 'Too long. Take a piece away.' };
    return null;
  }

  protected snapshot(): string {
    return JSON.stringify({ parts: this.parts, selected: this.selected });
  }

  protected restore(from: string): void {
    const was = JSON.parse(from) as { parts: Part[]; selected: number };
    this.parts = was.parts;
    this.selected = was.selected;
  }

  protected shape(): string {
    return JSON.stringify(this.parts);
  }

  protected raced(): string {
    return JSON.stringify(this.parts);
  }
}
