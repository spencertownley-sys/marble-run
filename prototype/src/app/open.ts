/** Opens a track file in the kind of builder it was made with. */
import type { GameData } from '../sim/data.ts';
import { TrackError } from '../sim/track.ts';
import { Draft } from './draft.ts';
import { FreeDraft } from './free.ts';

const MAX_BYTES = 1_000_000;

/** Throws a TrackError that says what is wrong. */
export function openMaking(id: string, text: string, data: GameData): Draft | FreeDraft {
  if (text.length > MAX_BYTES) throw new TrackError('Track files can be at most 1 MB.');
  let raw: unknown = null;
  try {
    raw = JSON.parse(text);
  } catch { /* not JSON, which Draft.open reports */ }
  const free = typeof raw === 'object' && raw !== null && (raw as { build?: unknown }).build === 'free';
  return free ? FreeDraft.open(id, text, data) : Draft.open(id, text, data);
}
