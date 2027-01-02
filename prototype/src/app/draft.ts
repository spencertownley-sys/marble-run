/**
 * A track being built: a start gate, the player's pieces, and a finish line that always sits on the open end.
 * So a draft can be raced at any moment. Positions are never stored. Every change lays the whole track again,
 * and the start is raised until the lowest piece sits on the table. No display code.
 */
import pieceData from '../../../data/pieces.json';
import { findClash } from '../sim/clearance.ts';
import type { GameData } from '../sim/data.ts';
import { cm, PIECES, settingsOf, type PieceData, type Settings } from '../sim/pieces.ts';
import { loadTrack, TrackError, type Track } from '../sim/track.ts';
import { Turtle } from '../sim/turtle.ts';

export interface Part {
  type: string;
  material: string;
  color?: string;
  settings: Settings;
}

export interface KitPiece {
  id: string;
  name: string;
  type: string;
  material?: string;
  color?: string;
  settings: Settings;
}

/** The pieces a player can place, by family. */
export const KIT = pieceData.groups as unknown as { name: string; kit: KitPiece[] }[];
export const LIMITS = pieceData.limits;

export interface Problem {
  /** Index into the pieces, gate included. */
  piece: number;
  /** One short reason. */
  say: string;
}

/** A draft laid out. `track` is null only if a piece can't be laid at all. */
export interface Laid {
  text: string;
  track: Track | null;
  problem: Problem | null;
}

/** Steps change more than this at a join and marbles trip or fly, so the next piece bends to meet the last one. */
const BIGGEST_KINK = 5;
/** Eight marbles side by side need this far to fall into single file. */
const FUNNEL_IN = 34;
/** Centimeters from the table to the lowest floor. */
const ABOVE_TABLE = 2;
const STEEPER = 1;
const LONGER = 1.25;

interface Look {
  type: string;
  material?: string;
  color?: string;
  settings?: Settings;
}
/** Keeps only the settings a piece really has, so nothing extra in a file is ever saved again. */
const partOf = (p: Look): Part => ({
  type: p.type, material: p.material ?? 'wood', ...(p.color ? { color: p.color } : {}),
  settings: Object.fromEntries(Object.entries(p.settings ?? {}).filter(([k]) => Object.hasOwn(PIECES[p.type]!, k))),
});
/** What a player may set by hand. A little tighter than what a track file may hold, so pieces stay in scale with the room. */
const HAND: Record<string, [least: number, most: number]> = pieceData.byHand as unknown as Record<string, [number, number]>;
const within = (type: string, key: string, v: number): number => {
  const l = PIECES[type]![key]!;
  return Math.round(Math.min(l.max, Math.max(l.min, v)) * 100) / 100;
};
/** A piece from a file may already be outside what a player can set. Then it stays put or comes back, and never jumps. */
const byHand = (type: string, key: string, now: number, next: number): number => {
  const [least, most] = HAND[key]!;
  return within(type, key, Math.min(Math.max(most, now), Math.max(Math.min(least, now), next)));
};
const full = (p: Part): Settings => settingsOf({ ...p, uid: 0, pos: [0, 0, 0], rot: [0, 0, 0] });

/** Makes each piece start as wide and nearly as steep as the last one ended. */
function join(parts: readonly Part[]): Part[] {
  let before: Settings | null = null;
  return parts.map((p) => {
    const part = before ? meet(p, before) : partOf(p);
    before = full(part);
    return part;
  });
}

function meet(p: Part, before: Settings): Part {
  const part = partOf(p);
  const own = full(part);
  if (own.slopeIn !== undefined && Math.abs(own.slopeIn - before.slopeOut!) > BIGGEST_KINK) part.settings.slopeIn = within(p.type, 'slopeIn', before.slopeOut!);
  else if (own.slopeIn !== undefined && p.settings.slopeIn === undefined) part.settings.slopeIn = within(p.type, 'slopeIn', before.slopeOut!);
  if (own.widthIn !== before.widthOut) part.settings.widthIn = within(p.type, 'widthIn', before.widthOut!);
  if (before.widthOut! - own.width! > 6 && p.settings.taperIn === undefined) {
    part.settings.taperIn = within(p.type, 'taperIn', Math.min(FUNNEL_IN, own.length ?? FUNNEL_IN));
  }
  return part;
}

/** Files hold pieces already joined. Takes the joining back out, so changing one piece still carries on into the next. */
function unjoin(parts: readonly Part[]): Part[] {
  const looks: Look[] = [...KIT.flatMap((g) => g.kit), pieceData.finish];
  return parts.map((p, i) => {
    if (i === 0) return p;
    const before = full(parts[i - 1]!);
    const same = JSON.stringify(full(p));
    const kit = looks.find((k) => k.type === p.type && k.settings?.angle === p.settings.angle && (k.material ?? 'wood') === p.material);
    let part = p;
    for (const key of ['slopeIn', 'widthIn', 'taperIn']) {
      if (part.settings[key] === undefined) continue;
      const { [key]: _, ...rest } = part.settings;
      const own = kit?.settings?.[key];
      // Pegs, spirals and gravel come with their own entry slope, so they get that one back.
      const less = { ...part, settings: own === undefined ? rest : { ...part.settings, [key]: own } };
      if (JSON.stringify(full(meet(less, before))) === same) part = less;
    }
    return part;
  });
}

const layAt = (parts: readonly Part[], height: number): Turtle => {
  const t = new Turtle([0, 0, height], 0);
  for (const p of parts) t.add(p.type, p.settings, p);
  return t;
};

/** Lowest and highest floor, in centimeters. */
function heights(track: Track): { low: number; high: number } {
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

export class Draft {
  id: string;
  name: string;
  /** Gate first, finish line last. */
  parts: Part[];
  /** The piece new ones are added after. Never the finish line. */
  selected: number;
  /** The room it stands in. */
  private place = 'tabletop';
  /** What test races found, and the pieces they found it for. */
  private found: { parts: string; test: { typicalSeconds: number; leadChanges: number } } | null = null;
  private undos: string[] = [];
  private redos: string[] = [];

  constructor(id: string, name: string, parts?: Part[]) {
    this.id = id;
    this.name = name;
    const first = (pieceData.first as string[]).map((k) => partOf(kitPiece(k)));
    this.parts = parts ?? [partOf(pieceData.start), ...first, partOf(pieceData.finish)];
    this.selected = this.parts.length - 2;
  }

  /** Opens any track file, including a built-in level or one from a friend. Throws a TrackError that says what is wrong. */
  static open(id: string, text: string, data: GameData): Draft {
    const track = loadTrack(text, data);
    const draft = new Draft(id, track.name, unjoin(track.pieces.map(partOf)));
    draft.place = track.place;
    const test = (JSON.parse(text) as { test?: { typicalSeconds?: unknown; leadChanges?: unknown } | null }).test;
    const leads = test?.leadChanges;
    if (test?.typicalSeconds === track.typicalSeconds && typeof leads === 'number' && leads >= 0 && leads < 1000) draft.measured(track.typicalSeconds, leads);
    return draft;
  }

  /** Keeps what test races found with the track, until its pieces change. */
  measured(seconds: number, leadChanges: number): void {
    this.found = { parts: JSON.stringify(this.parts), test: { typicalSeconds: Math.round(seconds * 10) / 10, leadChanges } };
  }

  /**
   * Makes a change and lays the track again. A change that no track file could hold is taken back, and `refused` says why.
   * `laid` is null if nothing changed.
   */
  attempt(act: (d: Draft) => void, data: GameData): { laid: Laid | null; refused: string | null } {
    const was = { state: this.snapshot(), undos: [...this.undos], redos: [...this.redos], parts: JSON.stringify(this.parts) };
    act(this);
    if (JSON.stringify(this.parts) === was.parts) return { laid: null, refused: null };
    const laid = this.lay(data);
    if (laid.track) return { laid, refused: null };
    this.restore(was.state);
    this.undos = was.undos;
    this.redos = was.redos;
    return { laid: null, refused: laid.problem!.say };
  }

  get canUndo(): boolean {
    return this.undos.length > 0;
  }

  get canRedo(): boolean {
    return this.redos.length > 0;
  }

  get full(): boolean {
    return this.parts.length >= LIMITS.pieces;
  }

  select(i: number): void {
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

  get canTurn(): boolean {
    const s = full(this.parts[this.selected]!);
    return s.turn !== undefined || (s.radius! > 0 && s.angle !== 0);
  }

  /** What `stretch` changes about the selected piece. */
  get sizeWord(): 'length' | 'size' | 'rows' | null {
    const p = this.parts[this.selected]!;
    if (p.type === 'start_gate') return null;
    if (p.type === 'peg_field') return 'rows';
    return p.type === 'swirl_funnel' || (full(p).radius! > 0 && full(p).angle !== 0) ? 'size' : 'length';
  }

  /** Bends the piece the other way. */
  turn(): void {
    if (!this.canTurn) return;
    this.edit(() => {
      const p = this.parts[this.selected]!;
      const s = full(p);
      if (s.turn !== undefined) {
        p.settings.turn = -s.turn;
        p.settings.exitTurn = -s.exitTurn!;
      } else {
        p.settings.angle = -s.angle!;
      }
    });
  }

  /** Steeper for 1, gentler for -1. */
  tilt(way: 1 | -1): void {
    this.edit(() => {
      const p = this.parts[this.selected]!;
      const s = full(p);
      p.settings.slopeOut = byHand(p.type, 'slopeOut', s.slopeOut!, s.slopeOut! + way * STEEPER);
      // Obstacles and spirals set their own slope the whole way down.
      if (p.settings.slopeIn !== undefined && this.selected > 0) p.settings.slopeIn = byHand(p.type, 'slopeIn', s.slopeIn!, s.slopeIn! + way * STEEPER);
    });
  }

  /** Longer for 1, shorter for -1. A curve gets wider or tighter, a funnel bigger or smaller, and pegs gain or lose rows. */
  stretch(way: 1 | -1): void {
    this.edit(() => {
      const p = this.parts[this.selected]!;
      const s = full(p);
      const by = way > 0 ? LONGER : 1 / LONGER;
      if (p.type === 'swirl_funnel') p.settings.rim = byHand(p.type, 'rim', s.rim!, s.rim! * by);
      else if (p.type === 'peg_field') {
        const rows = byHand(p.type, 'rows', s.rows!, s.rows! + way * 3);
        p.settings.length = within(p.type, 'length', s.length! + (rows - s.rows!) * s.rowGap!);
        p.settings.rows = rows;
      } else if (s.radius! > 0) p.settings.radius = byHand(p.type, 'radius', s.radius!, s.radius! * by);
      else p.settings.length = p.type === 'start_gate' ? s.length! : byHand(p.type, 'length', s.length!, s.length! * by);
    });
  }

  rename(name: string): void {
    this.name = name.trim().slice(0, 40) || 'My track';
  }

  clear(): void {
    this.edit(() => {
      this.parts = new Draft('', '').parts;
      this.selected = this.parts.length - 2;
    });
  }

  undo(): void {
    this.step(this.undos, this.redos);
  }

  redo(): void {
    this.step(this.redos, this.undos);
  }

  /** Lays the track, and says the first thing wrong with it. */
  lay(data: GameData): Laid {
    const parts = join(this.parts);
    const write = (height: number): string => JSON.stringify({
      ...layAt(parts, height).toTrack(this.name, this.id), place: this.place,
      ...(this.found?.parts === JSON.stringify(this.parts) ? { test: this.found.test } : {}),
    });
    try {
      const flat = loadTrack(write(0), data);
      const { low, high } = heights(flat);
      const text = write(Math.round((ABOVE_TABLE - low) * 100) / 100);
      const track = loadTrack(text, data);
      return { text, track, problem: this.problemWith(track, high - low) };
    } catch (e) {
      if (!(e instanceof TrackError)) throw e;
      return { text: write(0), track: null, problem: { piece: this.selected, say: e.message } };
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

  private snapshot(): string {
    return JSON.stringify({ parts: this.parts, selected: this.selected });
  }

  private restore(from: string): void {
    const was = JSON.parse(from) as { parts: Part[]; selected: number };
    this.parts = was.parts;
    this.selected = was.selected;
  }

  private edit(change: () => void): void {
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

export function kitPiece(id: string): KitPiece {
  const found = KIT.flatMap((g) => g.kit).find((k) => k.id === id);
  if (!found) throw new Error(`No piece called ${id}`);
  return found;
}

const NAMES: Record<string, string> = {
  start_gate: 'Start gate', straight: 'Straight', ramp: 'Ramp', curve: 'Curve', banked_curve: 'Banked curve', peg_field: 'Peg field',
  spinner: 'Spinner', swirl_funnel: 'Swirl funnel', finish_line: 'Finish line',
};
/** What to call a piece on screen. */
export const nameOf = (p: Pick<PieceData, 'type' | 'material' | 'settings'>): string =>
  p.material === 'gravel' ? 'Gravel' : Math.abs(p.settings?.angle ?? 0) > 360 ? 'Spiral' : NAMES[p.type] ?? p.type;
