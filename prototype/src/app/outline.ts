/** Draws a track as seen from straight above, for the small maps on the picker and the builder's buttons. */
import { buildPiece, cm, type Peg, type PieceData, type Section, type Settings, type Spinner } from '../sim/pieces.ts';
import type { Outline } from './contract.ts';

interface Built {
  sections: Section[];
  pegs: Pick<Peg, 'base'>[];
  spinners: Pick<Spinner, 'base'>[];
}
const POINT_EVERY = cm(4);
const EDGE = 9;
const flat = (v: readonly number[]): [number, number] => [Math.round((v[0]! / cm(1)) * 10) / 10, Math.round((v[2]! / cm(1)) * 10) / 10];

export function outlineOf(t: Built): Outline {
  const runs: [number, number][][] = [];
  const bowls: Outline['bowls'] = [];
  for (const sec of t.sections) {
    if (sec.kind === 'funnel') {
      const [x, y] = flat(sec.center);
      bowls.push({ x, y, r: sec.rim / cm(1) });
      continue;
    }
    let next = -Infinity;
    const run: [number, number][] = [];
    sec.rings.forEach((r, i) => {
      if (r.s < next && i < sec.rings.length - 1) return;
      next = r.s + POINT_EVERY;
      run.push(flat(r.c));
    });
    runs.push(run);
  }
  const all = [...runs.flat(), ...bowls.flatMap((b): [number, number][] => [[b.x - b.r, b.y - b.r], [b.x + b.r, b.y + b.r]])];
  const left = Math.min(...all.map((p) => p[0])) - EDGE;
  const top = Math.min(...all.map((p) => p[1])) - EDGE;
  return {
    runs, bowls, pegs: t.pegs.map((p) => flat(p.base)), spinners: t.spinners.map((p) => flat(p.base)),
    box: [left, top, Math.max(...all.map((p) => p[0])) + EDGE - left, Math.max(...all.map((p) => p[1])) + EDGE - top],
  };
}

/** One piece on its own. */
export function outlineOfPiece(type: string, settings: Settings): Outline {
  const piece: PieceData = { uid: 1, type, material: 'wood', pos: [0, 0, 0], rot: [0, 0, 0], settings };
  return outlineOf(buildPiece(piece, 0, 0));
}
