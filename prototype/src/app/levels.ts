/** Everything there is to race on: the built-in levels, then the player's own tracks. */
import type { GameData } from '../sim/data.ts';
import { cm } from '../sim/pieces.ts';
import { loadTrack, TrackError, type Track } from '../sim/track.ts';
import type { LevelCard } from './contract.ts';
import { openMaking } from './open.ts';
import { outlineOf } from './outline.ts';
import { LIMITS } from './parts.ts';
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
  const turned = track.features.reduce((sum, f) => sum + Math.abs(f.turn), 0);
  const count = (kind: string): number => track.features.filter((f) => f.kind === kind).length;
  return [
    { name: 'Steep', dots: dots((drop / long) * 35) },
    { name: 'Curves', dots: dots(1 + turned / long / 3) },
    { name: 'Bumps', dots: dots(1 + (track.pegs.length / long) * 2.7) },
    { name: 'Traffic', dots: dots(1 + count('spinner') * 0.5 + count('funnel')) },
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
  let problem: string | null = null;
  let unfinished = false;
  try {
    if (own) {
      const laid = openMaking(id, text, data).lay(data);
      if (!laid.track) throw new TrackError(laid.problem!.say);
      track = laid.course ?? laid.track;
      problem = laid.problem?.say ?? laid.todo;
      unfinished = !laid.problem && !laid.course;
    } else track = loadTrack(text, data);
  } catch {
    if (!own) return null;
    // Still the player's. Listed, so it can be saved to a file or deleted.
    return {
      id, own, name: 'A track that won’t open', about: '', seconds: null, tier: 'simple', problem: 'It can’t be opened.', unfinished: false, broken: true,
      traits: [], outline: { box: [0, 0, 1, 1], runs: [], bowls: [], pegs: [], spinners: [] },
    };
  }
  const { typicalSeconds, leadChanges } = measuredIn(text);
  return {
    id, own, name: track.name, about: track.about,
    seconds: typeof typicalSeconds === 'number' ? typicalSeconds : null,
    tier: tierOf(track, typeof leadChanges === 'number' ? leadChanges : USUAL_LEADS, LIMITS.heightCm),
    problem, unfinished, broken: false,
    traits: traitsOf(track),
    outline: outlineOf(track),
  };
}
