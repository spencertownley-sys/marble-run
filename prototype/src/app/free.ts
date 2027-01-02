/**
 * Free building: loose runs of pieces standing anywhere, at any height. Runs become one when their ends meet, and the
 * track can be raced once the gate's run reaches the finish line. No display code.
 */
import pieceData from '../../../data/pieces.json';
import { findClash } from '../sim/clearance.ts';
import type { GameData } from '../sim/data.ts';
import { dcos, dsin, radians, type V3 } from '../sim/dmath.ts';
import { buildPiece, cm, type PieceData } from '../sim/pieces.ts';
import { checkPiece, checkSize, FORMAT, loadTrack, NEWER, TrackError, type Track } from '../sim/track.ts';
import { Turtle, type RawTrack } from '../sim/turtle.ts';
import { bridges } from './bridge.ts';
import { heights } from './draft.ts';
import { ABOVE_TABLE, Making, type Laid, type Problem } from './making.ts';
import { FREE_HAND, full, join, kitPiece, LIMITS, partOf, unjoin, type Part } from './parts.ts';

/** Where a run starts, and which way it heads. Centimeters and degrees, as in track files. */
export interface Spot {
  at: V3;
  yaw: number;
}
interface Run extends Spot {
  parts: Part[];
}

/** An end nothing is joined to. Marbles leave by an exit and arrive at an entry. */
export interface End extends Spot {
  kind: 'exit' | 'entry';
  run: number;
}

/** A way to close a gap: these pieces go between the end of one run and the start of another. */
export interface Filling {
  from: number;
  to: number;
  parts: Part[];
}

const MAX_RUNS = 80;
/** How far apart the track file says everything may be. */
const MOST_REACH = 3000;
/** Runs that don't touch are this far apart along the track, so each is checked against the others. */
const APART = cm(200);
const MOST_TRIES = 30;
/** What an entry slopes at if the piece doesn't say, such as a funnel's rim. */
const USUAL_SLOPE = 3;

const mod = (yaw: number): number => yaw % 360;
const isGate = (p: Part | undefined): boolean => p?.type === 'start_gate';
const isFinish = (p: Part | undefined): boolean => p?.type === 'finish_line';
const turned = (p: V3, yaw: number): V3 => {
  const c = dcos(radians(yaw)), s = dsin(radians(yaw));
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
};
const layRun = (run: Run): Turtle => {
  const t = new Turtle(run.at, run.yaw);
  for (const p of join(run.parts)) t.add(p.type, p.settings, p);
  return t;
};
/** Fixes the first piece as it looks now, so cutting or joining never changes its shape. */
const settled = (parts: Part[]): Part[] => [join(parts)[0]!, ...parts.slice(1)];
/** Two ends this close, and heading the same way, already meet. */
const TOUCHING = 0.5;
const meets = (a: Spot, b: Spot): boolean => a.at.every((v, k) => Math.abs(v - b.at[k]!) < TOUCHING) && Math.abs(((a.yaw - b.yaw + 540) % 360 + 360) % 360 - 180) < 1;

const clone = (runs: readonly Run[]): Run[] => JSON.parse(JSON.stringify(runs)) as Run[];

/** Where a run must stand for it to join an end. `exit` is where it ends when it starts at the origin, heading along x. */
export function docked(exit: Spot, end: End): Spot {
  if (end.kind === 'exit') return { at: end.at, yaw: end.yaw };
  const yaw = mod(end.yaw - exit.yaw);
  const out = turned(exit.at, yaw);
  return { at: [end.at[0] - out[0], end.at[1] - out[1], end.at[2] - out[2]], yaw };
}

/** Some pieces laid from the origin: what they look like, where they end, and how low they go. */
export interface Shape {
  sections: Track['sections'];
  exit: Spot;
  low: number;
}
function shapeOf(parts: Part[]): Shape {
  const t = layRun({ at: [0, 0, 0], yaw: 0, parts });
  const track = display('', '', [t.pieces]);
  return { sections: track.sections, exit: { at: t.pos, yaw: t.yaw }, low: heights(track).low };
}
export const shapeOfKit = (kit: string): Shape => shapeOf([partOf(kitPiece(kit))]);
/** Nothing goes through the table. */
export const overTable = (height: number, shape: Shape): number => Math.max(height, ABOVE_TABLE - shape.low);

/** Puts runs side by side in one track that can be drawn and checked, whether or not it can be raced. */
function display(name: string, place: string, runs: PieceData[][]): Track {
  const track: Track = {
    name, about: '', place, pieces: runs.flat(), sections: [], pegs: [], spinners: [], checkpoints: [], features: [], gates: [], finishS: 0, endS: 0, typicalSeconds: 30,
  };
  let s = 0;
  let at: V3 | null = null;
  let index = 0;
  for (const run of runs) {
    // Two runs that only just touch are neighbors. Anything else has to keep clear.
    const touching = at !== null && run[0]!.pos.every((v, k) => Math.abs(v - at![k]!) < 0.5);
    if (at && !touching) s += APART;
    for (const piece of run) {
      const built = buildPiece(piece, index++, s);
      track.sections.push(...built.sections);
      track.pegs.push(...built.pegs);
      track.spinners.push(...built.spinners);
      if (built.finishS !== null) track.finishS = built.finishS;
      const last = built.sections.at(-1)!;
      s = last.kind === 'sweep' ? last.rings.at(-1)!.s : last.s1;
      at = built.exit.pos;
    }
  }
  const first = track.sections[0]!;
  if (first.kind === 'sweep') track.checkpoints.push({ s: first.rings[0]!.s + cm(3), ring: first.rings[0]!, section: 0, index: 0 });
  track.endS = s;
  return track;
}

export class FreeDraft extends Making {
  readonly kind = 'free';
  protected readonly hand = FREE_HAND;
  /** The gate's run is always first. */
  private runs: Run[];

  constructor(id: string, name: string, runs?: Run[]) {
    super(id, name);
    const { gate, finish } = pieceData.free as unknown as { gate: V3; finish: V3 };
    this.runs = runs ?? [{ at: gate, yaw: 0, parts: [partOf(pieceData.start)] }, { at: finish, yaw: 0, parts: [partOf(pieceData.finish)] }];
  }

  /** Opens a free-built file, finished or not, or any other track. Files are untrusted: every limit is checked first. */
  static open(id: string, text: string, data: GameData): FreeDraft {
    const bad = (say: string): never => { throw new TrackError(say); };
    const raw = JSON.parse(text) as Partial<RawTrack> & { loose?: unknown };
    if (typeof raw.format !== 'number') bad('This is not a track file.');
    if (raw.format! > FORMAT) bad(NEWER);
    const loose = raw.loose ?? [];
    if (!Array.isArray(raw.pieces) || !Array.isArray(loose) || !loose.every((r) => Array.isArray(r))) bad('This is not a track file.');
    const lists = [raw.pieces as PieceData[], ...(loose as PieceData[][])];
    const all = lists.flat();
    if (lists.length > MAX_RUNS || all.length > LIMITS.pieces * 2 || lists.some((l) => l.length === 0)) bad('This track has too many pieces.');
    for (const p of all) checkPiece(p, data);
    checkSize(all);
    if (all.filter((p) => p.type === 'start_gate').length !== 1 || all[0]!.type !== 'start_gate') bad('A track needs exactly one start gate, and it comes first.');
    if (all.filter((p) => p.type === 'finish_line').length !== 1 || !lists.some((l) => l.at(-1)!.type === 'finish_line')) bad('A track needs one finish line, with nothing after it.');
    const draft = new FreeDraft(id, '', lists.map((l) => ({ at: l[0]!.pos, yaw: l[0]!.rot[1], parts: unjoin(l.map(partOf)) })));
    draft.rename(typeof raw.name === 'string' ? raw.name : '');
    if (typeof raw.place === 'string') draft.place = raw.place.slice(0, 40);
    const { track, course, problem } = draft.lay(data);
    if (!track) bad(problem!.say);
    if (course) draft.remember(text, loadTrack(text, data).typicalSeconds);
    return draft;
  }

  get all(): readonly Part[] {
    return this.runs.flatMap((r) => r.parts);
  }

  /** The run the selected piece is in, and its place there. */
  private get here(): { run: number; k: number } {
    let k = this.selected;
    let run = 0;
    while (k >= this.runs[run]!.parts.length) k -= this.runs[run++]!.parts.length;
    return { run, k };
  }

  runOf(piece: number): number {
    let k = piece;
    return this.runs.findIndex((r) => (k -= r.parts.length) < 0);
  }

  spotOf(run: number): Spot {
    const { at, yaw } = this.runs[run]!;
    return { at, yaw };
  }

  shapeOfRun(run: number): Shape {
    return shapeOf(this.runs[run]!.parts);
  }

  /** The ends a run could be joined to. A kit piece, with no run yet, fits them all. */
  endsFor(run: number | null): End[] {
    const r = run === null ? null : this.runs[run]!;
    return this.ends().filter((e) => e.run !== run && !(r && isGate(r.parts[0]) && e.kind === 'exit') && !(r && isFinish(r.parts.at(-1)) && e.kind === 'entry'));
  }

  /** Every end something could be joined to. */
  ends(): End[] {
    return this.runs.flatMap((r, run): End[] => {
      const t = layRun(r);
      return [
        ...(isGate(r.parts[0]) ? [] : [{ kind: 'entry' as const, run, at: r.at, yaw: r.yaw }]),
        ...(isFinish(r.parts.at(-1)) ? [] : [{ kind: 'exit' as const, run, at: t.pos, yaw: t.yaw }]),
      ];
    });
  }

  /** Puts a kit piece after the selected one. Everything after it moves along. */
  add(kit: string): void {
    if (this.full) return;
    this.edit(() => {
      const { run, k } = this.here;
      const { parts } = this.runs[run]!;
      const part = partOf(kitPiece(kit));
      parts.splice(isFinish(parts[k]) ? k : k + 1, 0, part);
      this.choose(part);
    });
  }

  /** Stands a kit piece somewhere on its own. */
  put(kit: string, spot: Spot): void {
    if (this.full) return;
    this.edit(() => {
      const part = partOf(kitPiece(kit));
      this.runs.push({ at: spot.at, yaw: mod(spot.yaw), parts: [part] });
      this.choose(part);
    });
  }

  /** Joins a kit piece to an open end. */
  attach(kit: string, end: End): void {
    if (this.full) return;
    this.edit(() => {
      const part = partOf(kitPiece(kit));
      this.runs.push({ at: end.at, yaw: end.yaw, parts: [part] });
      this.dockRun(this.runs.length - 1, end);
      this.choose(part);
    });
  }

  /** Moves a whole run. */
  carry(run: number, spot: Spot): void {
    this.keeping(() => Object.assign(this.runs[run]!, { at: spot.at, yaw: mod(spot.yaw) }));
  }

  /** Moves a run so that it joins an open end of another. */
  dock(run: number, end: End): void {
    if (run !== end.run) this.keeping(() => this.dockRun(run, end));
  }

  /** Turns the selected run on the spot, around its selected piece. */
  spin(degrees: number): void {
    this.keeping(() => {
      const { run, k } = this.here;
      const r = this.runs[run]!;
      const pivot = layRun(r).pieces[k]!.pos;
      const from = turned([r.at[0] - pivot[0], r.at[1] - pivot[1], 0], degrees);
      Object.assign(r, { at: [pivot[0] + from[0], pivot[1] + from[1], r.at[2]], yaw: mod(r.yaw + degrees) });
    });
  }

  /** Raises or lowers the selected run, in centimeters. Nothing goes through the table. */
  raise(by: number): void {
    this.keeping(() => {
      const r = this.runs[this.here.run]!;
      const { low } = heights(display('', '', [layRun(r).pieces]));
      r.at = [r.at[0], r.at[1], r.at[2] + Math.max(by, ABOVE_TABLE - low)];
    });
  }

  /** The gate and the finish line stay. */
  get canRemove(): boolean {
    return !isGate(this.piece) && !isFinish(this.piece);
  }

  /** Takes the selected piece away. Everything else stays where it is, so this can leave a gap. */
  remove(): void {
    if (!this.canRemove) return;
    this.edit(() => {
      const { run, k } = this.here;
      const after = this.cut(run, k + 1);
      const r = this.runs[run]!;
      r.parts.pop();
      if (r.parts.length > 0) this.choose(r.parts.at(-1)!);
      else {
        this.runs.splice(run, 1);
        if (after) this.choose(after);
        else this.select(this.selected - 1);
      }
    });
  }

  get canCut(): boolean {
    return this.here.k > 0;
  }

  /** Lets go of everything before the selected piece. */
  cutHere(): void {
    if (this.canCut) this.keeping(() => this.cut(this.here.run, this.here.k));
  }

  get canBridge(): boolean {
    const open = this.runs.length > 1;
    const { parts } = this.runs[this.here.run]!;
    return open && !this.full && !(isGate(parts[0]) && isFinish(parts.at(-1)));
  }

  /** Finds pieces to close the gap between the selected run and the nearest one. Says why if it can't. */
  bridge(data: GameData): Filling | string {
    const before = this.lay(data);
    if (before.problem) return 'Fix the red piece first.';
    const mine = this.here.run;
    const ends = this.ends();
    const far = (a: Spot, b: Spot): number => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
    const exits = ends.filter((e) => e.kind === 'exit');
    const entries = ends.filter((e) => e.kind === 'entry');
    const own = exits.find((e) => e.run === mine);
    const into = entries.find((e) => e.run === mine);
    // Ends that already meet, as after breaking a track apart, need nothing between them.
    const ahead = into && exits.find((e) => e.run !== mine && meets(e, into));
    if (into && ahead) return { from: ahead.run, to: mine, parts: [] };
    const after = own && entries.find((e) => e.run !== mine && meets(own, e));
    if (own && after) return { from: mine, to: after.run, parts: [] };
    const pairs = (own ? entries.filter((e) => e.run !== mine).map((to) => ({ from: own, to })) : exits.filter((e) => e.run !== mine && into).map((from) => ({ from, to: into! })))
      .sort((a, b) => far(a.from, a.to) - far(b.from, b.to));
    let why: string | null = null;
    let tries = 0;
    for (const { from, to } of pairs) {
      const slopeOf = { from: full(this.runs[from.run]!.parts.at(-1)!).slopeOut!, to: full(join(this.runs[to.run]!.parts)[0]!).slopeIn ?? USUAL_SLOPE };
      const ways = bridges({ ...from, slope: slopeOf.from }, { ...to, slope: slopeOf.to });
      if (typeof ways === 'string') {
        why ??= ways;
        continue;
      }
      for (const parts of ways) {
        if (tries++ >= MOST_TRIES) break;
        const trial = new FreeDraft('', '', clone(this.runs));
        trial.fill({ from: from.run, to: to.run, parts });
        const { track, problem } = trial.lay(data);
        if (track && !problem) return { from: from.run, to: to.run, parts };
      }
      why ??= 'Something is in the way. Move one of them, and try again.';
    }
    return why ?? 'There is nothing to join this to.';
  }

  fill({ from, to, parts }: Filling): void {
    this.edit(() => {
      const a = this.runs[from]!;
      const next = this.runs[to]!;
      const chosen = parts.at(-1) ?? next.parts[0]!;
      a.parts.push(...parts);
      this.merge(a, next);
      this.choose(chosen);
    });
  }

  clear(): void {
    this.edit(() => {
      this.runs = new FreeDraft('', '').runs;
      this.selected = 0;
    });
  }

  /** Lays everything, raised if need be so that nothing goes through the table, and says the first thing wrong with it. */
  lay(data: GameData): Laid {
    let pieces = this.pieces();
    let track = display(this.name, this.place, pieces);
    const { low } = heights(track);
    if (low < ABOVE_TABLE - 0.01) {
      for (const r of this.runs) r.at = [r.at[0], r.at[1], Math.round((r.at[2] + ABOVE_TABLE - low) * 100) / 100];
      pieces = this.pieces();
      track = display(this.name, this.place, pieces);
    }
    const [main, ...loose] = pieces as [PieceData[], ...PieceData[][]];
    const text = JSON.stringify({
      ...Object.assign(new Turtle([0, 0, 0], 0), { pieces: main }).toTrack(this.name, this.id), place: this.place, build: 'free', loose, ...this.test,
    });
    const gate = main[0]!.pos;
    if (track.pieces.some((p) => p.pos.some((v, k) => Math.abs(v - gate[k]!) > MOST_REACH))) {
      return { text, track: null, course: null, problem: { piece: this.selected, say: 'That is too far from the start gate.' }, todo: null };
    }
    const problem = this.problemWith(track);
    const joined = isFinish(this.runs[0]!.parts.at(-1));
    try {
      // Loose pieces count too, or the file could be saved and never opened again.
      for (const p of track.pieces) checkPiece(p, data);
      checkSize(track.pieces);
      return {
        text, track, problem, course: joined ? loadTrack(text, data) : null,
        todo: joined ? null : 'Not joined up yet. Bring the green ends together, or press Join the gap.',
      };
    } catch (e) {
      if (!(e instanceof TrackError)) throw e;
      return { text, track: null, course: null, problem: { piece: this.selected, say: e.message }, todo: null };
    }
  }

  /**
   * A track for dropping a marble on the selected piece, even on a run that is joined to nothing. `first` is the piece
   * the run begins with, `from` the one to start at, and `until` is where the run ends.
   */
  trial(data: GameData): { track: Track; from: number; first: number; until: number } {
    const { run, k } = this.here;
    const r = this.runs[run]!;
    const first = this.runs.slice(0, run).reduce((n, x) => n + x.parts.length, 0);
    const parts = [...r.parts];
    const gate = !isGate(parts[0]);
    let at = r.at;
    if (gate) {
      // As wide as the piece it leads to, or that piece would be tested in a shape nobody sees.
      const { slopeIn = USUAL_SLOPE, widthIn } = full(join(parts)[0]!);
      const lead: Part = { type: 'start_gate', material: 'wood', settings: { slopeIn, slopeOut: slopeIn, ...(widthIn === undefined ? {} : { widthOut: widthIn }) } };
      const exit = layRun({ at: [0, 0, 0], yaw: r.yaw, parts: [lead] }).pos;
      at = [at[0] - exit[0], at[1] - exit[1], at[2] - exit[2]];
      parts.unshift(lead);
      parts[1] = join(r.parts)[0]!;
    }
    const open = !isFinish(parts.at(-1));
    if (open) parts.push(partOf(pieceData.finish));
    const t = layRun({ at, yaw: r.yaw, parts });
    const track = loadTrack(JSON.stringify(t.toTrack('Trial')), data);
    const last = track.checkpoints.at(-1)!.s;
    return { track, from: k + (gate ? 1 : 0), first, until: open ? last : Infinity };
  }

  private pieces(): PieceData[][] {
    let uid = 0;
    return this.runs.map((r) => {
      const before = uid;
      const { pieces } = layRun(r);
      uid += pieces.length;
      return pieces.map((p) => ({ ...p, uid: p.uid + before, ...(p.from === undefined ? {} : { from: p.from + before }) }));
    });
  }

  private problemWith(track: Track): Problem | null {
    const clash = findClash(track);
    if (clash) {
      const piece = clash.a === this.selected ? clash.a : clash.b;
      return { piece, say: `This runs into piece ${(piece === clash.a ? clash.b : clash.a) + 1}. Move it, turn it, or take it away.` };
    }
    if (heights(track).high > LIMITS.heightCm + 10) return { piece: this.selected, say: 'Too tall for the room. Bring something down.' };
    const { sections } = track;
    const long = sections.reduce((sum, s) => sum + (s.kind === 'sweep' ? s.rings.at(-1)!.s - s.rings[0]!.s : s.s1 - s.s0), 0);
    if (long > cm(LIMITS.lengthCm)) return { piece: this.selected, say: 'Too long. Take a piece away.' };
    return null;
  }

  /** Cuts a run in two before its piece `k`. Nothing moves. Returns the first piece of the new run, if there is one. */
  private cut(run: number, k: number): Part | null {
    const r = this.runs[run]!;
    if (k <= 0 || k >= r.parts.length) return null;
    const { pos, rot } = layRun(r).pieces[k]!;
    const parts = [join(r.parts)[k]!, ...r.parts.slice(k + 1)];
    // The selected piece stays the same object, so it stays selected.
    Object.assign(r.parts[k]!, parts[0]);
    parts[0] = r.parts[k]!;
    r.parts = r.parts.slice(0, k);
    this.runs.splice(run + 1, 0, { at: pos, yaw: rot[1], parts });
    return parts[0]!;
  }

  private merge(a: Run, b: Run): void {
    const first = b.parts[0]!;
    Object.assign(first, settled(b.parts)[0]);
    a.parts.push(...b.parts);
    this.runs.splice(this.runs.indexOf(b), 1);
  }

  private dockRun(run: number, end: End): void {
    const moving = this.runs[run]!;
    const other = this.runs[end.run]!;
    if (end.kind === 'exit') {
      this.merge(other, moving);
      return;
    }
    // End as steeply as the next piece begins, so nothing after the joint has to move.
    const { slopeIn } = full(join(other.parts)[0]!);
    if (slopeIn !== undefined) moving.parts.at(-1)!.settings.slopeOut = slopeIn;
    const t = layRun({ ...moving, at: [0, 0, 0], yaw: 0 });
    Object.assign(moving, docked({ at: t.pos, yaw: t.yaw }, end));
    this.merge(moving, other);
  }

  private choose(part: Part): void {
    this.selected = this.all.indexOf(part);
  }

  /** An edit that leaves the same piece selected, wherever it ends up. */
  private keeping(change: () => void): void {
    this.edit(() => {
      const { piece } = this;
      change();
      this.choose(piece);
    });
  }

  protected snapshot(): string {
    return JSON.stringify({ runs: this.runs, selected: this.selected });
  }

  protected restore(from: string): void {
    const was = JSON.parse(from) as { runs: Run[]; selected: number };
    this.runs = was.runs;
    this.selected = was.selected;
  }

  protected shape(): string {
    return JSON.stringify(this.runs);
  }

  protected raced(): string {
    return JSON.stringify(this.runs[0]!.parts);
  }
}
