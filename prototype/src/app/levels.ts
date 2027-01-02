/** Everything there is to race on: the built-in levels, then the player's own tracks. */
import type { GameData } from '../sim/data.ts';
import { cm } from '../sim/pieces.ts';
import { loadTrack, type Track } from '../sim/track.ts';
import type { LevelCard } from './contract.ts';
import { Draft, LIMITS } from './draft.ts';
import { outlineOf } from './outline.ts';
import { tierOf } from './tester.ts';

const dots = (v: number): number => Math.min(5, Math.max(1, Math.round(v)));

/**
 * One to five dots each, lined up with the marble stats: Steep with Roll, Curves with Grip, Bumps with Bounce,
 * and Traffic, where marbles are squeezed together, with Heft.
 */
export function traitsOf(track: Track): LevelCard['traits'] {
  const long = track.finishS;
  const zs = track.pieces.map((p) => p.pos[2]);
  const drop = cm(Math.max(...zs) - Math.min(...zs));
  const curved = track.features.reduce((sum, f) => (f.kind === 'curve' ? sum + f.s1 - f.s0 : sum), 0);
  const count = (kind: string): number => track.features.filter((f) => f.kind === kind).length;
  const rows = track.pieces.reduce((sum, p) => sum + (p.type === 'peg_field' ? p.settings?.rows ?? 9 : 0), 0);
  return [
    { name: 'Steep', dots: dots((drop / long) * 50) },
    { name: 'Curves', dots: dots((curved / long) * 7) },
    { name: 'Bumps', dots: dots(1 + rows / 9) },
    { name: 'Traffic', dots: dots(1 + count('spinner') * 1.2 + count('funnel')) },
  ];
}

/** Lead changes in a typical race, until a track has been measured. */
const USUAL_LEADS = 5;

interface Measured {
  typicalSeconds?: unknown;
  leadChanges?: unknown;
}
const measuredIn = (text: string): Measured => {
  const raw = JSON.parse(text) as { test?: unknown };
  return typeof raw.test === 'object' && raw.test !== null ? raw.test : {};
};

/** Null if the file won't load at all. */
export function levelOf(id: string, text: string, own: boolean, data: GameData): LevelCard | null {
  let track: Track;
  try {
    track = loadTrack(text, data);
  } catch {
    return null;
  }
  const { typicalSeconds, leadChanges } = measuredIn(text);
  return {
    id, own, name: track.name, about: track.about,
    seconds: typeof typicalSeconds === 'number' ? typicalSeconds : null,
    tier: tierOf(track, typeof leadChanges === 'number' ? leadChanges : USUAL_LEADS, LIMITS.heightCm),
    problem: own ? Draft.open(id, text, data).lay(data).problem?.say ?? null : null,
    traits: traitsOf(track),
    outline: outlineOf(track),
  };
}
