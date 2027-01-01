/** The lit room, the table, the track and the marbles. Moves things only from the recording. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameData } from '../sim/data.ts';
import { cm } from '../sim/pieces.ts';
import type { Race } from '../sim/race.ts';
import type { Track } from '../sim/track.ts';
import { labelTexture, marbleTexture, ringTexture, woodTexture } from './textures.ts';
import { buildTrackView, type TrackView } from './track-mesh.ts';

const UP = new THREE.Vector3(0, 1, 0);

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly bounds = new THREE.Box3();
  readonly marbles: THREE.Mesh[] = [];
  private readonly labels: THREE.Sprite[] = [];
  private readonly ring: THREE.Sprite;
  private mine = -1;
  private readonly view: TrackView;
  private readonly sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
  private readonly pose: number[] = [];

  constructor(host: HTMLElement, data: GameData, track: Track) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.append(this.renderer.domElement);

    this.scene.background = new THREE.Color('#2a211b');
    this.scene.fog = new THREE.Fog('#2a211b', 26, 60);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;

    this.view = buildTrackView(track, data.obstacles);
    this.scene.add(this.view.group);
    this.bounds.setFromObject(this.view.group);
    this.addTable();
    this.addLights();
    this.addMarbles(data);
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), depthTest: false, transparent: true }));
    this.ring.scale.setScalar(cm(data.physics.marbleRadiusCm) * 3.4);
    this.ring.renderOrder = 9;
    this.ring.visible = false;
    this.scene.add(this.ring);
  }

  /** Puts everything where the recording says it was at `seconds`. */
  show(race: Race, seconds: number): void {
    const rec = race.recording;
    if (!rec) return;
    const arms = this.view.arms;
    for (let i = 0; i < rec.bodies; i++) {
      const thing = i < this.marbles.length ? this.marbles[i]! : arms[i - this.marbles.length]!;
      rec.pose(i, seconds, this.pose);
      const [x, y, z, qx, qy, qz, qw] = this.pose as [number, number, number, number, number, number, number];
      thing.position.set(x, y, z);
      thing.quaternion.set(qx, qy, qz, qw).normalize();
      if (i < this.labels.length) this.labels[i]!.position.set(x, y + 0.2, z);
      if (i === this.mine) this.ring.position.set(x, y, z);
    }
  }

  get finish(): THREE.Vector3 {
    return this.view.finish;
  }

  setGate(open: number): void {
    const bar = this.view.gate.children[0]!;
    bar.position.y = cm(0.45) + cm(5) * open;
    bar.visible = open < 1;
  }

  /** Rings the player's marble in yellow. */
  setMine(i: number): void {
    this.mine = i;
    this.ring.visible = i >= 0;
  }

  setLabels(on: boolean): void {
    for (const l of this.labels) l.material.opacity = on ? 1 : 0;
  }

  hideMarble(i: number, hidden: boolean): void {
    this.marbles[i]!.visible = this.labels[i]!.visible = !hidden;
    if (i === this.mine) this.ring.visible = !hidden;
  }

  /** Keeps the sharp part of the shadows on the action. */
  lightAt(p: THREE.Vector3): void {
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).add(new THREE.Vector3(-4.5, 11, 5.5));
  }

  private addMarbles(data: GameData): void {
    const ball = new THREE.SphereGeometry(cm(data.physics.marbleRadiusCm), 40, 28);
    for (const def of data.marbles) {
      const mesh = new THREE.Mesh(
        ball,
        new THREE.MeshPhysicalMaterial({ map: marbleTexture(def.look), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }),
      );
      mesh.castShadow = true;
      this.marbles.push(mesh);
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: labelTexture(def.name, def.look.base), sizeAttenuation: false, depthTest: false, transparent: true }),
      );
      label.scale.set(0.088, 0.022, 1);
      label.center.set(0.5, 0);
      label.renderOrder = 10;
      this.labels.push(label);
      this.scene.add(mesh, label);
    }
  }

  private addTable(): void {
    const size = this.bounds.getSize(new THREE.Vector3());
    const mid = this.bounds.getCenter(new THREE.Vector3());
    const grain = woodTexture();
    grain.repeat.set(3, 9);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(size.x + 7, 0.5, size.z + 6),
      new THREE.MeshStandardMaterial({ color: '#7d4f2e', map: grain, roughness: 0.5 }),
    );
    top.position.set(mid.x, -0.25, mid.z);
    top.receiveShadow = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: '#3a2d25', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -7.4;
    this.scene.add(top, floor);
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight('#fff3df', '#5a4030', 0.75));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.012;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -7;
    cam.right = cam.top = 7;
    cam.near = 1;
    cam.far = 32;
    this.sun.up.copy(UP);
    this.scene.add(this.sun, this.sun.target);
  }
}
