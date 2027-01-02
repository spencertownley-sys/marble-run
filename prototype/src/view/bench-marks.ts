/** What free building draws over the track: the piece in hand, and a green marker on every open end. */
import * as THREE from 'three';
import type { V3 } from '../sim/dmath.ts';
import { cm, toWorld, type Section } from '../sim/pieces.ts';
import type { Stage } from './stage.ts';
import { sectionGeometry } from './track-mesh.ts';

const OPEN = '#37d67a';
const HELD = '#f2b632';
const BALL = cm(1.7);
const ARROW = 0.07;

export interface Mark {
  at: V3;
  yaw: number;
}

export class BenchMarks {
  private readonly ghost = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly pole: THREE.Mesh;
  private readonly spot: THREE.Mesh;
  private readonly skin = new THREE.MeshStandardMaterial({ color: HELD, transparent: true, opacity: 0.62, roughness: 0.6, side: THREE.DoubleSide });
  private readonly ends = new THREE.Group();
  private readonly green = new THREE.MeshBasicMaterial({ color: OPEN, transparent: true, opacity: 0.85, depthTest: false });
  private readonly lit = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false });
  private readonly arrow = new THREE.ConeGeometry(BALL, BALL * 2.4, 20).rotateZ(-Math.PI / 2);

  constructor(stage: Stage) {
    const line = new THREE.MeshBasicMaterial({ color: HELD, transparent: true, opacity: 0.7 });
    this.pole = new THREE.Mesh(new THREE.CylinderGeometry(cm(0.25), cm(0.25), 1, 8), line);
    this.spot = new THREE.Mesh(new THREE.RingGeometry(cm(2), cm(2.8), 32).rotateX(-Math.PI / 2), line);
    this.ghost.add(this.body, this.pole, this.spot);
    this.ghost.visible = this.ends.visible = false;
    stage.scene.add(this.ghost, this.ends);
  }

  /** The shape in hand, laid from the origin and heading along x. Null puts it away. */
  hold(sections: readonly Section[] | null): void {
    for (const m of this.body.children) (m as THREE.Mesh).geometry.dispose();
    this.body.clear();
    this.ghost.visible = false;
    for (const g of sections ? sectionGeometry(sections) : []) this.body.add(new THREE.Mesh(g, this.skin));
  }

  place(at: V3, yaw: number, joined: boolean): void {
    const [x, y, z] = toWorld(at);
    this.ghost.visible = true;
    this.ghost.position.set(x, 0, z);
    this.body.position.y = y;
    this.body.rotation.y = THREE.MathUtils.degToRad(yaw);
    this.pole.scale.y = Math.max(0.01, y);
    this.pole.position.y = y / 2;
    this.spot.position.y = cm(0.2);
    this.skin.color.set(joined ? OPEN : HELD);
  }

  hide(): void {
    this.ghost.visible = false;
  }

  setEnds(ends: readonly Mark[], hot: number): void {
    this.ends.clear();
    ends.forEach((e, i) => {
      const m = new THREE.Mesh(this.arrow, i === hot ? this.lit : this.green);
      const [x, y, z] = toWorld(e.at);
      m.position.set(x, y + cm(5), z);
      m.rotation.y = THREE.MathUtils.degToRad(e.yaw);
      m.renderOrder = 8;
      this.ends.add(m);
    });
    this.ends.visible = true;
  }

  /** Keeps the arrows the same size on screen, however far away they are. */
  update(eye: THREE.Vector3): void {
    for (const m of this.ends.children) m.scale.setScalar(THREE.MathUtils.clamp(eye.distanceTo(m.position) * ARROW, 0.5, 3));
  }

  clear(): void {
    this.hold(null);
    this.ends.clear();
    this.ends.visible = false;
  }
}
