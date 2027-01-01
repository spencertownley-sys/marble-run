import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Stage } from './stage.ts';

export type CameraMode = 'mine' | 'chase' | 'pack' | 'free';
export const CAMERA_NAMES: Record<CameraMode, string> = { mine: 'Your marble', chase: 'Behind your marble', pack: 'The leaders', free: 'Whole track (drag to look)' };
const ORDER: CameraMode[] = ['mine', 'chase', 'pack', 'free'];

export interface Shot {
  /** Racer indexes, first to last. */
  order: number[];
  /** The marble to follow: yours, or the leader. */
  star: number;
  /** Way the track runs under the star. */
  heading: readonly [number, number, number];
  /** Look down more steeply, so a funnel's rim hides nobody. */
  bowl: boolean;
  /** Way the track runs at the finish line. */
  finishHeading: readonly [number, number, number];
  /** The star is in, so hold on the line for everyone else. */
  starHome: boolean;
}

/** Four plain cameras for now. The director and extra windows come in Step 0.6. */
export class Cameras {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 120);
  mode: CameraMode = 'mine';
  private readonly orbit: OrbitControls;
  private readonly stage: Stage;
  private readonly look = new THREE.Vector3();
  private readonly heading = new THREE.Vector3(1, 0, 0);
  private distance = 5;
  private tilt = 0.96;
  private fresh = true;

  constructor(stage: Stage) {
    this.stage = stage;
    this.orbit = new OrbitControls(this.camera, stage.renderer.domElement);
    this.orbit.enabled = false;
    this.orbit.maxPolarAngle = Math.PI * 0.49;
  }

  get lookingAt(): THREE.Vector3 {
    return this.mode === 'free' ? this.orbit.target : this.look;
  }

  next(): void {
    this.set(ORDER[(ORDER.indexOf(this.mode) + 1) % ORDER.length]!);
  }

  set(mode: CameraMode): void {
    this.mode = mode;
    this.cut();
    this.orbit.enabled = mode === 'free';
    if (mode !== 'free') return;
    const mid = this.stage.bounds.getCenter(new THREE.Vector3());
    this.orbit.target.copy(mid);
    // Back away until every corner of the track fits, whatever shape the window is.
    const { min, max } = this.stage.bounds;
    const corners = [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z))));
    for (let back = 10; back < 60; back += 0.5) {
      this.camera.position.copy(mid).add(new THREE.Vector3(0, back * 0.56, back * 0.83));
      this.camera.lookAt(mid);
      this.camera.updateMatrixWorld();
      if (corners.every((c) => { const p = c.clone().project(this.camera); return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.95; })) break;
    }
  }

  /** Jump straight to the next position instead of gliding there. */
  cut(): void {
    this.fresh = true;
  }

  /** Before the drop: in front of the gate, looking back at all eight faces, high in the picture so the setup card sits below them. */
  lineUp(): void {
    if (this.mode === 'free') return;
    const box = new THREE.Box3().setFromPoints(this.stage.marbles.map((m) => m.position));
    box.getCenter(this.look);
    this.camera.position.copy(this.look).add(new THREE.Vector3(3.3, 1.05, 0.3));
    this.camera.lookAt(this.look.clone().add(new THREE.Vector3(0, -0.98, 0)));
    this.fresh = false;
  }

  update(dt: number, shot: Shot): void {
    if (this.mode === 'free') {
      this.orbit.update();
      return;
    }
    const at = (racer: number): THREE.Vector3 => this.stage.marbles[racer]!.position;
    const ease = (rate: number): number => (this.fresh ? 1 : 1 - Math.exp(-rate * dt));
    const star = at(shot.star);

    if (shot.starHome) {
      // Stand past the line and look back, so each marble comes toward you as it crosses.
      const ahead = new THREE.Vector3(shot.finishHeading[0], 0, shot.finishHeading[2]).normalize();
      this.look.lerp(this.stage.finish.clone().addScaledVector(ahead, -0.5), ease(3));
      this.camera.position.lerp(this.stage.finish.clone().addScaledVector(ahead, 2.9).add(new THREE.Vector3(0, 1.75, 1.5)), ease(3));
    } else if (this.mode !== 'chase') {
      // Frame the star plus whoever is close enough to matter.
      const near = shot.order.map(at).filter((p) => p.distanceTo(star) < (this.mode === 'mine' ? 2.2 : 3.2));
      const box = new THREE.Box3().setFromPoints(near);
      const target = box.getCenter(new THREE.Vector3()).lerp(star, this.mode === 'mine' ? 0.6 : 0.35);
      const spread = box.getSize(new THREE.Vector3()).length();
      this.look.lerp(target, ease(5));
      this.distance += (THREE.MathUtils.clamp(2.9 + spread * 0.95, 3.2, 6) - this.distance) * ease(1.8);
      this.tilt += ((shot.bowl ? 1.08 : 0.96) - this.tilt) * ease(2);
      const spot = new THREE.Vector3(0, Math.sin(this.tilt), Math.cos(this.tilt)).multiplyScalar(this.distance).add(this.look);
      this.camera.position.lerp(spot, ease(9));
    } else {
      this.heading.lerp(new THREE.Vector3(shot.heading[0], 0, shot.heading[2]).normalize(), ease(5)).normalize();
      this.look.lerp(star, ease(14));
      const spot = this.look.clone().addScaledVector(this.heading, -1.7).add(new THREE.Vector3(0, 1.25, 0));
      this.camera.position.lerp(spot, ease(10));
    }
    this.fresh = false;
    this.camera.lookAt(this.look);
  }
}
