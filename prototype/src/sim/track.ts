/** Reads a .mrtrack file, checks it, and assembles it. Files are untrusted: every limit is checked first. */
import type { GameData } from './data.ts';
import { dcos, dot, dsin, mad, PI, radians, sub, type V3 } from './dmath.ts';
import {
  buildPiece, cm, PIECES, ringAt, settingsOf, type Peg, type PieceData, type Ring, type Section, type Spinner, type SweepSection,
} from './pieces.ts';

export const FORMAT = 1;
export const NEWER = 'This track was made with a newer version. Please update the game.';
const MAX_BYTES = 1_000_000;
const MAX_PIECES = 300;
const MAX_DISTANCE_CM = 3000;
/** What one track may ask the computer to build. A file is checked against these before anything is made. */
const MAX_LENGTH_CM = 10_000;
const MAX_PEGS = 1500;
const MAX_MOVING = 24;
const MAX_FUNNELS = 24;

export class TrackError extends Error {}

/** A place marbles go back to: the entry of a piece. */
export interface Checkpoint {
  s: number;
  ring: Ring;
  section: number;
  /** Where in that section to start looking for a marble put down here. */
  index: number;
}

/** A stretch worth watching. Anything not listed is open road. */
export interface Feature {
  kind: 'gate' | 'curve' | 'pegs' | 'spinner' | 'funnel';
  s0: number;
  s1: number;
  /** Degrees turned, for curves. */
  turn: number;
}

export interface Track {
  name: string;
  /** One line about it, or nothing. */
  about: string;
  place: string;
  pieces: PieceData[];
  sections: Section[];
  pegs: Peg[];
  spinners: Spinner[];
  checkpoints: Checkpoint[];
  features: Feature[];
  gates: V3[];
  finishS: number;
  endS: number;
  /** How long a marble usually takes, measured in test races and saved with the track. */
  typicalSeconds: number;
}

const fail = (message: string): never => {
  throw new TrackError(message);
};
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isTriple = (v: unknown): v is V3 => Array.isArray(v) && v.length === 3 && v.every(isNumber);

export function checkPiece(p: PieceData, data: GameData): void {
  if (typeof p !== 'object' || p === null) fail('This is not a track file.');
  if (!isNumber(p.uid)) fail('This is not a track file.');
  if (typeof p.type !== 'string' || typeof p.material !== 'string') fail(`Piece ${p.uid} can't be read.`);
  if (p.settings !== undefined && (typeof p.settings !== 'object' || p.settings === null)) fail(`Piece ${p.uid} can't be read.`);
  const limits = Object.hasOwn(PIECES, p.type) ? PIECES[p.type]! : fail(`This track uses a piece this game doesn't have: "${p.type.slice(0, 30)}".`);
  if (!Object.hasOwn(data.surfaces, p.material)) fail(`Unknown material: "${p.material.slice(0, 30)}".`);
  if (p.color !== undefined && !/^#[0-9a-f]{6}$/i.test(String(p.color))) fail(`Piece ${p.uid} has a bad color.`);
  if (!isTriple(p.pos) || !isTriple(p.rot)) fail(`Piece ${p.uid} has a bad position.`);
  for (const [key, limit] of Object.entries(limits)) {
    const v: unknown = p.settings?.[key];
    if (v === undefined) continue;
    if (!isNumber(v) || v < limit.min || v > limit.max) fail(`Piece ${p.uid}: ${key} must be ${limit.min} to ${limit.max}.`);
  }
}

/** Adds up what the track would build, without building it. */
export function checkSize(pieces: PieceData[]): void {
  let long = 0;
  let pegs = 0;
  for (const p of pieces) {
    const set = settingsOf(p);
    long += p.type === 'swirl_funnel' ? set.catchLength! : set.radius! > 0 && set.angle !== 0 ? (Math.abs(set.angle!) * PI * set.radius!) / 180 : set.length!;
    if (p.type === 'peg_field') pegs += set.rows! * Math.ceil(set.width! / set.pegGap!);
  }
  const count = (type: string): number => pieces.filter((p) => p.type === type).length;
  if (long > MAX_LENGTH_CM) fail(`A track can be at most ${MAX_LENGTH_CM / 100} meters long.`);
  if (pegs > MAX_PEGS) fail('This track has too many pegs.');
  if (count('spinner') > MAX_MOVING) fail('This track has too many spinners.');
  if (count('swirl_funnel') > MAX_FUNNELS) fail('This track has too many funnels.');
}

function readJson(text: string): unknown {
  let raw: unknown = null;
  try {
    raw = JSON.parse(text);
  } catch { /* not JSON at all, which the next line reports */ }
  return typeof raw === 'object' && raw !== null ? raw : fail('This is not a track file.');
}

function parse(text: string, data: GameData): { name: string; about: string; place: string; pieces: PieceData[]; typicalSeconds: number } {
  if (text.length > MAX_BYTES) fail('Track files can be at most 1 MB.');
  const raw = readJson(text) as { format?: unknown; name?: unknown; about?: unknown; place?: unknown; pieces?: unknown; test?: { typicalSeconds?: unknown } };
  if (!isNumber(raw.format)) fail('This is not a track file.');
  if ((raw.format as number) > FORMAT) fail(NEWER);
  if (!Array.isArray(raw.pieces) || raw.pieces.length < 2 || raw.pieces.length > MAX_PIECES) fail('A track needs 2 to 300 pieces.');
  const pieces = raw.pieces as PieceData[];
  for (const p of pieces) checkPiece(p, data);
  if (pieces.filter((p) => p.type === 'start_gate').length !== 1 || pieces[0]!.type !== 'start_gate') {
    fail('A track needs exactly one start gate, and it comes first.');
  }
  if (pieces[pieces.length - 1]!.type !== 'finish_line') fail('A track needs a finish line at the end.');
  for (const p of pieces) {
    if (p.pos.some((v, k) => Math.abs(v - pieces[0]!.pos[k]!) > MAX_DISTANCE_CM)) fail(`The track would end up too far from the start. It can reach ${MAX_DISTANCE_CM / 100} meters each way.`);
  }
  checkSize(pieces);
  const typical = raw.test?.typicalSeconds;
  const typicalSeconds = isNumber(typical) && typical > 0 && typical <= data.rules.maxRaceSeconds ? typical : 30;
  const words = (v: unknown, other: string, most: number): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : other);
  return { name: words(raw.name, 'Untitled', 40), about: words(raw.about, '', 140), place: words(raw.place, 'tabletop', 40), pieces, typicalSeconds };
}

/** Joins neighboring channels into one continuous surface, so there are no seams to trip on. */
function pushSections(into: Section[], added: Section[]): void {
  for (const sec of added) {
    const last = into[into.length - 1];
    if (sec.kind === 'sweep' && last?.kind === 'sweep' && !sec.capStart) {
      const seam = last.rings.pop()!;
      last.rings.push({ ...sec.rings[0]!, c: seam.c, t: seam.t, right: seam.right, up: seam.up, half: seam.half, wall: seam.wall });
      last.rings.push(...sec.rings.slice(1));
      last.capEnd = sec.capEnd;
    } else {
      into.push(sec);
    }
  }
}

const exitRing = (sections: Section[]): Ring => {
  const last = sections[sections.length - 1]!;
  if (last.kind !== 'sweep') throw new TrackError('A piece has to end in a channel.');
  return last.rings[last.rings.length - 1]!;
};

function sameSpot(a: PieceData, exit: { pos: V3; yaw: number }): boolean {
  const gap = a.pos.reduce((m, v, k) => Math.max(m, Math.abs(v - exit.pos[k]!)), 0);
  const d = radians(a.rot[1] - exit.yaw);
  return gap < 0.02 && dcos(d) > 0.9999 && Math.abs(dsin(d)) < 0.01;
}

/** One lane each, side by side, so nobody starts ahead. */
function gateSpots(first: SweepSection, radius: number, lanes: number): V3[] {
  const ring = ringAt(first.rings, first.rings[0]!.s + cm(3));
  const gap = radius * 2 * 1.08;
  return Array.from({ length: lanes }, (_, i) =>
    mad(mad(ring.c, ring.right, (i - (lanes - 1) / 2) * gap), ring.up, radius * 1.01),
  );
}

export function loadTrack(text: string, data: GameData): Track {
  const { name, about, place, pieces, typicalSeconds } = parse(text, data);
  const track: Track = {
    name, about, place, pieces, sections: [], pegs: [], spinners: [], checkpoints: [], features: [], gates: [], finishS: 0, endS: 0,
    typicalSeconds,
  };
  let s = 0;
  let exit: { pos: V3; yaw: number } | null = null;
  pieces.forEach((piece, i) => {
    if (exit && !sameSpot(piece, exit)) fail(`Piece ${piece.uid} doesn't join the one before it.`);
    const built = buildPiece(piece, i, s);
    exit = built.exit;
    const firstSweep = built.sections[0]!.kind === 'sweep' ? built.sections[0]! as SweepSection : null;
    pushSections(track.sections, built.sections);
    const at = track.sections.findIndex((sec) => sec.kind === 'sweep' && sec.rings.some((r) => r.piece === i));
    if (firstSweep && i > 0) {
      const ring = ringAt(firstSweep.rings, s + cm(1));
      const index = (track.sections[at] as SweepSection).rings.findIndex((r) => r.piece === i);
      track.checkpoints.push({ s: ring.s, ring, section: at, index });
    }
    track.pegs.push(...built.pegs);
    track.spinners.push(...built.spinners);
    if (built.finishS !== null) track.finishS = built.finishS;
    const last = built.sections[built.sections.length - 1]!;
    const s0 = s;
    s = last.kind === 'sweep' ? last.rings[last.rings.length - 1]!.s : last.s1;
    const turn = Math.abs(piece.settings?.angle ?? PIECES[piece.type]!.angle?.def ?? 0);
    const kind = piece.type === 'swirl_funnel' ? 'funnel' : piece.type === 'peg_field' ? 'pegs' : piece.type === 'spinner' ? 'spinner'
      : piece.type === 'start_gate' ? 'gate' : piece.type.endsWith('curve') && turn > 0 ? 'curve' : null;
    const bowl = built.sections[0]!;
    // Pegs and spinners stop mattering once a marble is past the last of them, not at the end of the piece.
    const clear = built.pegs.length ? built.pegs[built.pegs.length - 1]!.base : built.spinners[0]?.base;
    const t = built.spinners[0]?.t ?? exitRing(built.sections).t;
    const end = exitRing(built.sections);
    const past = clear ? Math.max(0, dot(sub(end.c, clear), t) - cm(data.obstacles.spinner.armHalfLengthCm)) : 0;
    if (kind) track.features.push({ kind, s0, s1: bowl.kind === 'funnel' ? bowl.s1 : s - past, turn });
  });
  const first = track.sections[0] as SweepSection;
  const start = ringAt(first.rings, first.rings[0]!.s + cm(3));
  track.checkpoints.unshift({ s: start.s, ring: start, section: 0, index: 0 });
  track.gates = gateSpots(first, cm(data.physics.marbleRadiusCm), data.rules.racers);
  track.endS = s;
  return track;
}

export const featureAt = (track: Track, s: number): Feature | undefined => track.features.find((f) => s >= f.s0 && s < f.s1);
export const nextFeature = (track: Track, s: number): Feature | undefined => track.features.find((f) => f.s0 > s);

/** The piece that distance `s` falls in. */
export function pieceAt(track: Track, s: number): number {
  for (const sec of track.sections) {
    if (sec.kind === 'funnel') {
      if (s < sec.s1) return sec.piece;
      continue;
    }
    const ring = sec.rings.find((r) => r.s >= s);
    if (ring) return ring.piece;
  }
  return track.pieces.length - 1;
}
