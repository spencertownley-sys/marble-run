/** What every track is made of: the pieces a player can place, how one meets the next, and how each can be changed. No display code. */
import pieceData from '../../../data/pieces.json';
import { PIECES, settingsOf, type PieceData, type Settings } from '../sim/pieces.ts';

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
/** How high a new piece appears: well below the gate, so track can run downhill to it. */
export const PUT_AT = pieceData.free.height;

/** Steps change more than this at a join and marbles trip or fly, so the next piece bends to meet the last one. */
export const BIGGEST_KINK = 5;
/** Eight marbles side by side need this far to fall into single file. */
const FUNNEL_IN = 34;
const STEEPER = 1;
const BEND = 15;
const LONGER = 1.25;

interface Look {
  type: string;
  material?: string;
  color?: string;
  settings?: Settings;
}
/** Keeps only the settings a piece really has, so nothing extra in a file is ever saved again. */
export const partOf = (p: Look): Part => ({
  type: p.type, material: p.material ?? 'wood', ...(p.color ? { color: p.color } : {}),
  settings: Object.fromEntries(Object.entries(p.settings ?? {}).filter(([k]) => Object.hasOwn(PIECES[p.type]!, k))),
});
/** What a player may set by hand. A little tighter than what a track file may hold, so pieces stay in scale with the room. */
export type Hand = Record<string, [least: number, most: number]>;
export const SNAP_HAND = pieceData.byHand as unknown as Hand;
/** Free building may also climb, and drop harder. */
export const FREE_HAND: Hand = { ...SNAP_HAND, ...(pieceData.byHandFree as unknown as Hand) };
const within = (type: string, key: string, v: number): number => {
  const l = PIECES[type]![key]!;
  return Math.round(Math.min(l.max, Math.max(l.min, v)) * 100) / 100;
};
/** A piece from a file may already be outside what a player can set. Then it stays put or comes back, and never jumps. */
const byHand = (hand: Hand, type: string, key: string, now: number, next: number): number => {
  const [least, most] = hand[key]!;
  return within(type, key, Math.min(Math.max(most, now), Math.max(Math.min(least, now), next)));
};
export const full = (p: Part): Settings => settingsOf({ ...p, uid: 0, pos: [0, 0, 0], rot: [0, 0, 0] });

/** Makes each piece start as wide and nearly as steep as the last one ended. */
export function join(parts: readonly Part[]): Part[] {
  let before: Settings | null = null;
  return parts.map((p) => {
    const part = before ? meet(p, before) : partOf(p);
    before = full(part);
    return part;
  });
}

export function meet(p: Part, before: Settings): Part {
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
export function unjoin(parts: readonly Part[]): Part[] {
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

/** Curves and funnels can go either way. */
export function canTurn(p: Part): boolean {
  const s = full(p);
  return s.turn !== undefined || (s.radius! > 0 && s.angle !== 0);
}

/** Bends the piece the other way. */
export function turnPart(p: Part): void {
  const s = full(p);
  if (s.turn !== undefined) {
    p.settings.turn = -s.turn;
    p.settings.exitTurn = -s.exitTurn!;
  } else if (canTurn(p)) p.settings.angle = -s.angle!;
}

export const canBend = (p: Part): boolean => full(p).turn === undefined && canTurn(p);

/** Turns further for 1, less far for -1. */
export function bendPart(p: Part, way: 1 | -1, hand: Hand): void {
  if (!canBend(p)) return;
  const { angle } = full(p);
  const size = Math.abs(angle!);
  p.settings.angle = Math.sign(angle!) * byHand(hand, p.type, 'angle', size, size + way * BEND);
}

/** Steeper for 1, gentler for -1. */
export function tiltPart(p: Part, way: 1 | -1, hand: Hand): void {
  const s = full(p);
  p.settings.slopeOut = byHand(hand, p.type, 'slopeOut', s.slopeOut!, s.slopeOut! + way * STEEPER);
  // Obstacles and spirals set their own slope the whole way down.
  if (p.settings.slopeIn !== undefined && p.type !== 'start_gate') p.settings.slopeIn = byHand(hand, p.type, 'slopeIn', s.slopeIn!, s.slopeIn! + way * STEEPER);
}

/** What `stretchPart` changes about a piece. */
export function sizeWord(p: Part): 'length' | 'size' | 'rows' | null {
  if (p.type === 'start_gate') return null;
  if (p.type === 'peg_field') return 'rows';
  return canTurn(p) ? 'size' : 'length';
}

/** Longer for 1, shorter for -1. A curve gets wider or tighter, a funnel bigger or smaller, and pegs gain or lose rows. */
export function stretchPart(p: Part, way: 1 | -1, hand: Hand): void {
  const s = full(p);
  const by = way > 0 ? LONGER : 1 / LONGER;
  if (p.type === 'start_gate') return;
  if (p.type === 'swirl_funnel') p.settings.rim = byHand(hand, p.type, 'rim', s.rim!, s.rim! * by);
  else if (p.type === 'peg_field') {
    const rows = byHand(hand, p.type, 'rows', s.rows!, s.rows! + way * 3);
    p.settings.length = within(p.type, 'length', s.length! + (rows - s.rows!) * s.rowGap!);
    p.settings.rows = rows;
  } else if (s.radius! > 0) p.settings.radius = byHand(hand, p.type, 'radius', s.radius!, s.radius! * by);
  else p.settings.length = byHand(hand, p.type, 'length', s.length!, s.length! * by);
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
