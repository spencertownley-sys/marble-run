import { buildPiece, type PieceData, type Settings } from './pieces.ts';
import type { V3 } from './dmath.ts';

export interface RawTrack {
  format: number;
  id: string;
  version: number;
  name: string;
  /** One line for the level picker. */
  about?: string;
  author: { steamId: string; displayName: string };
  place: string;
  pieces: PieceData[];
  customPieces: unknown[];
  cameras: unknown[];
  /** Measured in test races. */
  test?: { typicalSeconds: number; leadChanges?: number };
}

const round = (v: number): number => Math.round(v * 1e5) / 1e5;

/** Lays pieces end to end, so a track can be written as a list instead of hand-typed positions. */
export class Turtle {
  pieces: PieceData[] = [];
  /** The open end, in file units. */
  pos: V3;
  yaw: number;

  constructor(pos: V3, yaw: number) {
    this.pos = pos;
    this.yaw = yaw;
  }

  add(type: string, settings: Settings = {}, look: { material?: string; color?: string } = {}): this {
    const uid = this.pieces.length + 1;
    const piece: PieceData = {
      uid, type, material: look.material ?? 'wood',
      ...(look.color ? { color: look.color } : {}),
      pos: this.pos.map(round) as V3, rot: [0, round(this.yaw), 0],
      ...(uid > 1 ? { from: uid - 1 } : {}),
      settings,
    };
    this.pieces.push(piece);
    const { exit } = buildPiece(piece, 0, 0);
    this.pos = exit.pos;
    this.yaw = exit.yaw;
    return this;
  }

  toTrack(name: string, id = '00000000-0000-4000-8000-000000000000'): RawTrack {
    return {
      format: 1, id, version: 1, name,
      author: { steamId: '0', displayName: 'Marble Run' },
      place: 'tabletop', pieces: this.pieces, customPieces: [], cameras: [],
    };
  }
}
