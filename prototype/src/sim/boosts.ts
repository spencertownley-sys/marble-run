/** What each boost does, when it looks good, and how it can be wasted. Every number comes from data/boosts.json. */
import type { RigidBody } from '@dimforge/rapier3d-deterministic-compat';
import type { BoostDef, BoostsFile, GameData } from './data.ts';
import { dot, mad, type V3 } from './dmath.ts';
import type { Cursor } from './locate.ts';
import type { MarbleBody } from './marble.ts';
import { cm } from './pieces.ts';
import { featureAt, nextFeature, type Track } from './track.ts';

/** One use of one boost. */
export interface Slot {
  id: string;
  used: boolean;
  /** Seconds left, 0 when it isn't running. */
  left: number;
  /** Catch-up scaling, fixed at the moment of the press. */
  strength: number;
  /** How much it has done so far, in its own units. Decides whether it was wasted. */
  did: number;
}

/** What a boost can see: this marble's own state and the road, never a chosen rival. */
export interface Situation {
  track: Track;
  cursor: Cursor;
  speed: number;
  /** Distance to the nearest marble directly ahead in the lane. */
  clearAhead: number;
}

export const PLAYABLE = ['tailwind', 'grip', 'bounce_save'];

export function boostOf(data: GameData, id: string): BoostDef {
  const def = PLAYABLE.includes(id) ? data.boosts.list.find((b) => b.id === id) : undefined;
  if (!def) throw new Error(`The boost "${id}" isn't in this version.`);
  return def;
}

export const newSlot = (id: string): Slot => ({ id, used: false, left: 0, strength: 1, did: 0 });

/** Nothing extra in the lead, growing to the limit for a marble far enough behind. */
export function catchUp(gapSeconds: number, c: BoostsFile['catchUp']): number {
  return c.atLead + (c.atMax - c.atLead) * Math.min(1, Math.max(0, gapSeconds / c.maxGapSeconds));
}

/** Whether the button should glow. It says conditions are good, not that this is the best moment. */
export function looksGood(def: BoostDef, now: Situation): boolean {
  const { track, cursor } = now;
  const here = featureAt(track, cursor.s);
  const next = nextFeature(track, cursor.s);
  switch (def.id) {
    case 'tailwind':
      return cursor.onSurface && !here && (next?.s0 ?? track.finishS) - cursor.s > cm(def.openRoadCm!)
        && next?.kind !== 'funnel' && now.clearAhead > cm(def.clearAheadCm!) && now.speed < def.slowerThan!;
    case 'grip': {
      const bend = here?.kind === 'curve' ? here : next?.kind === 'curve' && next.s0 - cursor.s < cm(def.leadCm!) ? next : null;
      return bend !== null && cursor.s - bend.s0 < cm(def.leadCm!) && bend.turn >= def.hardTurnDegrees! && now.speed > def.fasterThan!;
    }
    case 'bounce_save': {
      const drop = here?.kind === 'funnel' ? here : null;
      return drop !== null && drop.s1 - cursor.s < (drop.s1 - drop.s0) * def.nearDrop!;
    }
    default:
      return false;
  }
}

/** Pushes for one step. Fixed in strength, so a heavy marble gets less from them. */
export function applyBoost(slot: Slot, def: BoostDef, body: RigidBody, track: Track, cursor: Cursor, dt: number): void {
  if (slot.id === 'tailwind' && cursor.onSurface && !featureAt(track, cursor.s)) {
    // Like real wind, and only out in the open: it pulls a marble up toward its own speed, so a slow one gains most and a fast one little.
    const v = body.linvel();
    const along = v.x * cursor.dir[0] + v.y * cursor.dir[1] + v.z * cursor.dir[2];
    const k = Math.max(0, def.windSpeed! - along) * def.windForce! * slot.strength * dt;
    push(body, cursor.dir, k);
    slot.did += k;
  }
  if (slot.id === 'grip' && cursor.onSurface && cursor.bend !== 0) {
    // Holds the marble against the surface's sideways throw, toward the inside line.
    const v = body.linvel();
    const k = Math.min(def.hold! * dt, Math.abs(cursor.bend) * (v.x * v.x + v.y * v.y + v.z * v.z) * body.mass() * dt);
    push(body, cursor.right, cursor.bend > 0 ? k : -k);
    slot.did += k;
  }
}

/** Called after each step while Bounce Save is armed. Returns true once it has caught a landing. */
export function catchLanding(slot: Slot, def: BoostDef, body: RigidBody, b: MarbleBody, before: V3, cursor: Cursor, gravityStep: number): boolean {
  const v = body.linvel();
  const now: V3 = [v.x, v.y, v.z];
  const hit: V3 = [now[0] - before[0], now[1] - before[1] + gravityStep, now[2] - before[2]];
  const up = cursor.up;
  const landing = dot(hit, up);
  if (landing < def.hardLanding! || landing < 0.7 * Math.sqrt(dot(hit, hit))) return false;
  const was = Math.sqrt(dot(before, before));
  // Speed along the surface after the landing, topped back up toward what it had in the air.
  const flat = mad(now, up, -dot(now, up));
  const speed = Math.sqrt(dot(flat, flat));
  const gain = Math.min(Math.max(0, was * def.keep! - speed) * b.mass, def.push! * slot.strength);
  push(body, cursor.dir, gain);
  slot.did += gain;
  return true;
}

export function wasWasted(slot: Slot, def: BoostDef): boolean {
  return slot.did < def.wastedBelow!;
}

function push(body: RigidBody, d: V3, k: number): void {
  body.applyImpulse({ x: d[0] * k, y: d[1] * k, z: d[2] * k }, true);
}
