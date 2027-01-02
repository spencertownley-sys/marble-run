/** Where each kind of camera stands and looks. Positions in, a pose out: nothing here remembers anything. */
import * as THREE from 'three';
import type { ViewState } from '../app/contract.ts';
import type { V3 } from '../sim/dmath.ts';
import { cm, ringAt, type Ring, type SweepSection } from '../sim/pieces.ts';
import type { Track } from '../sim/track.ts';
import { RULES, type Shot } from './director.ts';
import { sceneryOf, type Scenery } from './scenery.ts';
import type { Sight } from './sight.ts';
import { samplesOf, type Spot } from './trackside.ts';

export interface Pose {
  at: THREE.Vector3;
  look: THREE.Vector3;
  /** Degrees, top to bottom. */
  fov: number;
}
/** What the cameras need from the stage: where the marbles are. */
export interface Actors {
  readonly marbles: readonly { readonly position: THREE.Vector3 }[];
}

/** How steeply the view from above looks down, flattest first, how far back it stands, and how much a tripod camera takes in. */
const ON_A_TABLE = { tilts: [1.08, 1.28, 1.45], back: 1, tripod: 2.7 };
/** In a house, stand back and look across, so you can see which room the race is in. */
const INDOORS = { tilts: [0.8, 1.08, 1.28, 1.45], back: 1.6, tripod: 4 };

const UP = new THREE.Vector3(0, 1, 0);
const vec = (v: V3): THREE.Vector3 => new THREE.Vector3(v[0], v[1], v[2]);
export const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
const degrees = (height: number, distance: number): number => THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / distance));

export class Rigs {
  readonly spots: readonly Spot[];
  /** Width over height of the picture, so narrow windows still fit everyone. */
  aspect = 16 / 9;
  private readonly actors: Actors;
  private readonly sight: Sight;
  private readonly line: Ring;
  private readonly bowls: { center: THREE.Vector3; rim: number }[];
  /** Which side of the finish line has the clear view. 1 is the right of the track. */
  private readonly side: number;
  private readonly house: Scenery | null;
  private readonly framing: typeof INDOORS;

  constructor(actors: Actors, track: Track, sight: Sight, spots: readonly Spot[]) {
    this.actors = actors;
    this.sight = sight;
    this.house = sceneryOf(track);
    this.framing = this.house ? INDOORS : ON_A_TABLE;
    this.spots = spots;
    this.bowls = track.sections.flatMap((s) => (s.kind === 'funnel' ? [{ center: vec(s.center), rim: s.rim }] : []));
    const end = track.sections.find((s): s is SweepSection => s.kind === 'sweep' && s.rings[s.rings.length - 1]!.s >= track.finishS)!;
    this.line = ringAt(end.rings, track.finishS);
    const run = samplesOf(track).filter((p) => p.s > track.finishS - RULES.finishZone);
    const seen = (side: number): number => {
      const at = v3(this.beside(side).at);
      return run.reduce((sum, p) => sum + p.at.filter((q) => sight.clear(at, q)).length, 0);
    };
    // If both sides are clear, stand on the same side as the last fixed camera, so marbles keep running the same way.
    const last = spots[spots.length - 1];
    const usual = last && vec(last.pos).sub(vec(this.line.c)).dot(vec(this.line.right)) > 0 ? 1 : -1;
    this.side = seen(usual) >= seen(-usual) * 0.95 ? usual : -usual;
  }

  pose(shot: Shot, state: ViewState, heading: THREE.Vector3): Pose {
    switch (shot.lens) {
      case 'overhead': return this.overhead(shot.subject, state);
      case 'trackside': return this.trackside(shot.subject, state, this.spots[shot.spot]!);
      case 'chase': return this.chase(shot.subject, heading);
      case 'eye': return this.eye(shot.subject, state, heading);
      case 'finish': return this.beside(this.side);
    }
  }

  /** Above the track on the open side, framing the marble and whoever is near it. */
  private overhead(i: number, state: ViewState): Pose {
    const star = this.place(i);
    if (state.racers[i]!.inBowl) return this.overBowl(star);
    const mates = state.players.includes(i) ? state.players : [];
    const near = state.racers.flatMap((r, k) => {
      const reach = mates.includes(k) ? 4 : 2.2;
      return k === i || (r.racing && this.place(k).distanceTo(star) < reach) ? [this.place(k)] : [];
    });
    const box = new THREE.Box3().setFromPoints(near);
    const look = box.getCenter(new THREE.Vector3()).lerp(star, mates.length > 1 ? 0.25 : 0.55);
    const spread = box.getSize(new THREE.Vector3()).length();
    const back = THREE.MathUtils.clamp(3.1 + spread * 0.95, 3.4, 6.2) * this.framing.back / Math.min(1, this.aspect / 1.3);
    // Steeper if something hides the star from the usual angle.
    for (const tilt of this.framing.tilts) {
      const at = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(back).add(look);
      if (tilt > 1.3 || this.sight.clear(v3(at), this.top(star))) return { at, look, fov: 40 };
    }
    return { at: look.clone().addScaledVector(UP, back), look, fov: 40 };
  }

  /** The whole funnel, leaning toward the marble, so the circling makes sense. */
  private overBowl(star: THREE.Vector3): Pose {
    const bowl = this.bowls.reduce((a, b) => (a.center.distanceTo(star) < b.center.distanceTo(star) ? a : b));
    // Off center, so the bowl sits up and to the left of the small windows.
    const look = bowl.center.clone().addScaledVector(UP, -0.3).lerp(star, 0.2).add(new THREE.Vector3(bowl.rim * 0.35, 0, bowl.rim * 0.16));
    const back = (bowl.rim * 2.8) / Math.min(1, this.aspect / 1.3);
    return { at: look.clone().add(new THREE.Vector3(0, Math.sin(1.12), Math.cos(1.12)).multiplyScalar(back)), look, fov: 40 };
  }

  /** A fixed camera that turns and zooms to hold its marble, like a person on a tripod. */
  private trackside(i: number, state: ViewState, spot: Spot): Pose {
    const star = this.place(i);
    const at = vec(spot.pos);
    const near = state.racers.flatMap((r, k) => (r.racing && this.place(k).distanceTo(star) < 1.6 ? [this.place(k)] : []));
    const look = new THREE.Box3().setFromPoints([star, ...near]).getCenter(new THREE.Vector3()).lerp(star, 0.6);
    return { at, look, fov: THREE.MathUtils.clamp(degrees(this.framing.tripod, at.distanceTo(look)), 16, 46) };
  }

  /** Behind and above, looking past the marble at what is coming. Comes in close if something is in the way. */
  private chase(i: number, heading: THREE.Vector3): Pose {
    const star = this.place(i);
    const flat = new THREE.Vector3(heading.x, 0, heading.z).normalize();
    const look = star.clone().addScaledVector(flat, 0.75);
    for (const k of [1, 0.8, 0.6, 0.45]) {
      const at = star.clone().addScaledVector(flat, -1.55 * k).addScaledVector(UP, 0.35 + 0.6 * k);
      if (k === 0.45 || this.sight.clear(v3(at), this.top(star))) return { at, look, fov: 48 };
    }
    return { at: star, look, fov: 48 };
  }

  /** Just over the marble, looking where it is going. Never turns with its spin. */
  private eye(i: number, state: ViewState, heading: THREE.Vector3): Pose {
    const star = this.place(i);
    const flat = new THREE.Vector3(heading.x, 0, heading.z).normalize();
    const at = star.clone().addScaledVector(flat, -0.1).addScaledVector(UP, 0.24);
    const look = at.clone().addScaledVector(flat, 3).addScaledVector(UP, state.racers[i]!.heading[1] * 3 - 0.45);
    return { at, look, fov: 62 };
  }

  /** Fixed, square to the line, with the last stretch on one side and the run-off on the other. */
  private beside(side: number): Pose {
    const { c, t, right } = this.line;
    const look = vec(c).addScaledVector(vec(t), -1.2);
    const at = look.clone().addScaledVector(vec(right), side * 3.9).addScaledVector(UP, 3.7);
    return { at, look, fov: 35 / Math.min(1, this.aspect / 1.6) };
  }

  /**
   * The photo finish: high over the track and square to the line, closing in as the two racers reach it. It stands just
   * before the line, because from right above it the finish banner would hide the very thing you want to see.
   */
  photo(pair: readonly [number, number]): Pose {
    const { c, t, right } = this.line;
    const along = vec(t);
    const back = Math.max(0, ...pair.map((i) => -this.place(i).sub(vec(c)).dot(along)));
    const before = Math.max(0.55, back / 2);
    const look = vec(c).addScaledVector(along, -before);
    const at = look.clone().addScaledVector(vec(right), this.side * 0.9).addScaledVector(UP, 2.3);
    const wide = before * 2 + 1.2;
    return { at, look, fov: degrees(wide / this.aspect, at.distanceTo(look)) };
  }

  /** Before the drop in a house: the whole place, then a flight to the gate. */
  private flyIn({ wide }: Scenery, close: number, gate: Pose): Pose {
    const k = THREE.MathUtils.smoothstep(close, 0.13, 0.72);
    return { at: vec(wide.at).lerp(gate.at, k), look: vec(wide.look).lerp(gate.look, Math.min(1, k * 1.6)), fov: gate.fov };
  }

  /** Before the drop: in front of the gate looking back at every face. `close` goes from 0 on the setup card to 1 at the drop. */
  lineUp(close: number): Pose {
    const box = new THREE.Box3().setFromPoints(this.actors.marbles.map((m) => m.position));
    const mid = box.getCenter(new THREE.Vector3());
    const k = THREE.MathUtils.smoothstep(close, 0, 1);
    const at = mid.clone().add(new THREE.Vector3(3.3 - 1.1 * k, 1.05 - 0.3 * k, 0.3 - 0.1 * k));
    // On the setup card they sit high in the picture, clear of the card.
    const gate = { at, look: mid.clone().addScaledVector(UP, -0.98 * (1 - k) - 0.05 * k), fov: 40 };
    return this.house ? this.flyIn(this.house, close, gate) : gate;
  }

  place(i: number): THREE.Vector3 {
    return this.actors.marbles[i]!.position.clone();
  }

  /** The top of a marble, which shows over a wall before the rest does. */
  top(p: THREE.Vector3): V3 {
    return [p.x, p.y + cm(0.55), p.z];
  }
}
