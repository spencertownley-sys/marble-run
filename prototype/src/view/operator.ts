/** One camera operator: holds a shot and moves the camera smoothly, or jumps when the shot changes. */
import * as THREE from 'three';
import type { ViewState } from '../app/contract.ts';
import { same, type Facing, type Lens, type Shot } from './director.ts';
import type { Pose, Rigs } from './rigs.ts';

/** How fast each camera catches up with where it should be. Higher is stiffer. */
const PACE: Record<Lens, { at: number; look: number; turn: number; lead: number }> = {
  overhead: { at: 5, look: 5, turn: 9, lead: 0.25 },
  trackside: { at: 99, look: 7, turn: 9, lead: 0.2 },
  chase: { at: 14, look: 14, turn: 4, lead: 0 },
  eye: { at: 40, look: 40, turn: 5, lead: 0 },
  finish: { at: 99, look: 99, turn: 9, lead: 0 },
};
/** The eye view never turns faster than this, in radians a second, so nobody feels sick. */
const EYE_TURN = 2.6;
const EYE_BOB = 9;
/** A marble that moves further than this in one frame was put back on the track. */
const JUMP = 1.2;

const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const headingOf = (state: ViewState, i: number): THREE.Vector3 => {
  const [x, , z] = state.racers[i]!.heading;
  return new THREE.Vector3(x, 0, z).normalize();
};

/** Which way a view looks along and across the track. Nothing in a funnel, where marbles go every way. */
export function facingOf(pose: { at: THREE.Vector3; look: THREE.Vector3 }, state: ViewState, i: number): Facing {
  if (state.racers[i]!.inBowl) return [0, 0];
  const h = headingOf(state, i);
  const d = pose.look.clone().sub(pose.at).setY(0).normalize();
  return [d.x * h.x + d.z * h.z, d.z * h.x - d.x * h.z];
}

export class Operator {
  readonly camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.04, 140);
  readonly look = new THREE.Vector3();
  shot: Shot | null = null;
  private yaw = 0;
  private speed = 0;
  private readonly was = new THREE.Vector3();

  /** Moves toward a shot, or straight to it if it is a new one. */
  follow(shot: Shot, rigs: Rigs, state: ViewState): void {
    const i = shot.subject;
    const star = rigs.place(i);
    const fresh = !this.shot || !same(shot, this.shot) || star.distanceTo(this.was) > JUMP;
    const pace = PACE[shot.lens];
    const h = headingOf(state, i);
    this.was.copy(star);
    this.shot = shot;
    this.speed += (state.racers[i]!.speed - this.speed) * (fresh ? 1 : ease(3, state.dt));
    this.turn(Math.atan2(h.x, h.z), shot.lens, fresh ? 1 : ease(pace.turn, state.dt), fresh ? Infinity : EYE_TURN * state.dt);

    const pose = rigs.pose(shot, state, new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
    if (pace.lead > 0 && state.racers[i]!.racing && !state.racers[i]!.inBowl) {
      // Easing trails behind a moving marble. Aim ahead by that much, and a little more, so it has room to run into.
      const ahead = h.multiplyScalar(Math.min(this.speed, 9) * (1 / pace.look) * (fresh ? 0 : 1) + pace.lead);
      pose.look.add(ahead);
      if (shot.lens === 'overhead') pose.at.add(ahead);
    }
    if (shot.lens === 'eye') this.ride(pose, state.dt, fresh);
    else this.glide(pose, fresh ? Infinity : state.dt, pace.at, pace.look);
  }

  /** Glides to a pose, or jumps there if `dt` is Infinity. */
  glide(pose: Pose, dt: number, at: number, look: number): void {
    this.camera.position.lerp(pose.at, ease(at, dt));
    this.look.lerp(pose.look, ease(look, dt));
    this.zoom(pose.fov, ease(2.5, dt));
  }

  /** Before the race and in the photo finish there is no marble to follow, just a pose. */
  hold(pose: Pose, dt: number): void {
    this.shot = null;
    this.glide(pose, dt, 6, 6);
  }

  facing(state: ViewState): Facing {
    return this.shot ? facingOf({ at: this.camera.position, look: this.look }, state, this.shot.subject) : [0, 0];
  }

  /** Keeps up with the marble exactly, but softens its bouncing and keeps the horizon level. */
  private ride(pose: Pose, dt: number, fresh: boolean): void {
    const y = fresh ? pose.at.y : this.camera.position.y + (pose.at.y - this.camera.position.y) * ease(EYE_BOB, dt);
    const gaze = pose.look.clone().sub(pose.at);
    this.camera.position.set(pose.at.x, y, pose.at.z);
    this.look.copy(this.camera.position).add(gaze);
    this.zoom(pose.fov, 1);
  }

  private turn(goal: number, lens: Lens, share: number, most: number): void {
    const gap = Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw));
    const step = gap * share;
    this.yaw += lens === 'eye' ? THREE.MathUtils.clamp(step, -most, most) : step;
  }

  private zoom(fov: number, share: number): void {
    this.camera.fov += (fov - this.camera.fov) * share;
    this.camera.lookAt(this.look);
  }

  /** Sets the picture's shape. Call before drawing or checking what is in view. */
  frame(aspect: number, zoom = 1): void {
    this.camera.aspect = aspect;
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
