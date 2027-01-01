/** What a friend's feedback says, and where it is kept. Nothing here is ever sent anywhere: the friend pastes it to Spencer. */
import type { FinalCard } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { clockText, ordinal } from './format.ts';

export type Again = 'Yes' | 'Maybe' | 'No';
export const AGAIN: readonly Again[] = ['Yes', 'Maybe', 'No'];

export interface Answer {
  again: Again;
  moment: string;
  name: string;
}

interface BoostLog {
  name: string;
  at: number | null;
  wasted: boolean;
}

interface PlayerLog {
  marble: string;
  place: number;
  seconds: number | null;
  /** Seconds behind the winner. */
  behind: number | null;
  boosts: BoostLog[];
}

export interface RaceLog {
  players: PlayerLog[];
  margin: number | null;
}

export interface Saved {
  /** Every race finished on this computer. */
  played: number;
  /** The latest ones in full, oldest first. */
  races: RaceLog[];
  /** The one-time question has been shown, or answered without it. */
  asked: boolean;
  answers: Answer[];
}

const KEEP_RACES = 20;
const SHOW_RACES = 10;
const ASK_AFTER = 3;
const STORE_KEY = 'marble-run-feedback';

export const nothingSaved = (): Saved => ({ played: 0, races: [], asked: false, answers: [] });

/** The parts of a finished race worth telling Spencer. */
export function raceLog(card: FinalCard, marbles: MarbleDef[], nameOf: (boost: string) => string): RaceLog {
  const best = card.results[0]?.seconds ?? null;
  const players = card.players.map((p, i) => {
    const r = card.results.find((x) => x.racer === p.marble);
    const seconds = r?.seconds ?? null;
    return {
      marble: marbles[p.marble]?.name ?? '',
      place: r?.place ?? 0,
      seconds,
      behind: seconds === null || best === null ? null : seconds - best,
      boosts: (card.notes[i] ?? []).map((n) => ({ name: nameOf(n.boost), at: n.at, wasted: n.wasted })),
    };
  });
  return { players, margin: card.margin };
}

export function addRace(saved: Saved, race: RaceLog): void {
  saved.played++;
  saved.races = [...saved.races, race].slice(-KEEP_RACES);
}

/** True once, after the third race. */
export const shouldAsk = (saved: Saved): boolean => !saved.asked && saved.played >= ASK_AFTER;

/** The message a friend copies. Plain text, so it pastes anywhere. */
export function feedbackText(answer: Answer, saved: Saved): string {
  const lines = ['Marble Run feedback', `Want to go again? ${answer.again}`];
  const moment = oneLine(answer.moment);
  const name = oneLine(answer.name);
  if (moment) lines.push(`Best or worst moment: ${moment}`);
  if (name) lines.push(`From: ${name}`);
  lines.push(`Races on this computer: ${saved.played}`);
  const shown = saved.races.slice(-SHOW_RACES);
  const first = saved.played - shown.length + 1;
  if (first > 1 && shown.length > 0) lines.push(`The last ${shown.length}:`);
  shown.forEach((race, i) => lines.push(...raceLines(race, first + i)));
  return lines.join('\n');
}

function raceLines(race: RaceLog, number: number): string[] {
  const two = race.players.length > 1;
  const close = race.margin === null ? '' : `, top two ${race.margin.toFixed(3)} s apart`;
  return [`Race ${number}${close}`, ...race.players.map((p, i) => `  ${two ? `P${i + 1} ` : ''}${playerText(p)}`)];
}

function playerText(p: PlayerLog): string {
  const behind = p.behind !== null && p.behind > 0 ? ` (${p.behind.toFixed(3)} behind)` : '';
  const result = p.seconds === null ? 'did not finish' : `${ordinal(p.place)}, ${p.seconds.toFixed(3)} s${behind}`;
  const boosts = p.boosts.map((b) => (b.at === null ? `${b.name} never used` : `${b.name} at ${clockText(b.at)} ${b.wasted ? 'wasted' : 'worked'}`));
  return [`${p.marble}: ${result}`, ...boosts].join('. ');
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Reading the storage at all can throw, for a page opened from disk or in a private window. */
const browserStore = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function load(store: Pick<Storage, 'getItem'> | null = browserStore()): Saved {
  try {
    const raw = JSON.parse(store?.getItem(STORE_KEY) ?? 'null') as Partial<Saved> | null;
    if (!raw || typeof raw.played !== 'number' || !Array.isArray(raw.races) || !Array.isArray(raw.answers)) return nothingSaved();
    return { played: raw.played, races: raw.races, asked: raw.asked === true, answers: raw.answers };
  } catch {
    return nothingSaved();
  }
}

/** Returns false if the browser won't keep it. The game carries on from memory. */
export function save(saved: Saved, store: Pick<Storage, 'setItem'> | null = browserStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(STORE_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}
