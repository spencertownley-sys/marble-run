/** The lit room, the table, the track and the marbles. Moves things only from the recording. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameData, MarbleDef } from '../sim/data.ts';
import { cm } from '../sim/pieces.ts';
import type { Race } from '../sim/race.ts';
import type { Track } from '../sim/track.ts';
import { buildScenery } from './house.ts';
import { sceneryOf, type Scenery } from './scenery.ts';
import { labelTexture, marbleTexture, ringTexture, woodTexture } from './textures.ts';
import { buildTrackView, type TrackView } from './track-mesh.ts';

const UP = new THREE.Vector3(0, 1, 0);
const LABEL_WIDTH = 0.088;
/** What the track stands on, by place. */
const TABLES: Record<string, string> = {
  tabletop: '#7d4f2e', desk: '#4b3a33', workbench: '#8d6f4b', bookshelf: '#5d3523', garden: '#7b8257',
};

function tableGrain(): THREE.Texture {
  const t = woodTexture().clone();
  t.repeat.set(3, 9);
  return t;
}

/** Frees the graphics memory of everything in here. Textures are shared, so they stay. */
function scrap(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    (o.geometry as THREE.BufferGeometry).dispose();
    for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
  });
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly bounds = new THREE.Box3();
  readonly marbles: THREE.Mesh[] = [];
  private readonly labels: THREE.Sprite[] = [];
  /** One ring for each person: yellow, then white. */
  private readonly rings: THREE.Sprite[];
  private players: number[] = [];
  private view!: TrackView;
  /** The table a track stands on, or the room it runs through. */
  private table: THREE.Mesh | null = null;
  private readonly floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: '#3a2d25', roughness: 1 }));
  /** Who each marble is right now. */
  private field: MarbleDef[];
  private marks: { mesh: THREE.Mesh; was: THREE.Material; now: THREE.Material }[] = [];
  private readonly sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
  private readonly pose: number[] = [];
  private readonly data: GameData;
  private readonly grain = tableGrain();

  constructor(host: HTMLElement, data: GameData) {
    this.data = data;
    this.field = [...data.marbles];
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.append(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;

    this.addFloor();
    this.addLights();
    this.addMarbles(data);
    this.rings = ['#f2b632', '#f6f3ec'].map((color) => {
      const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(color), depthTest: false, transparent: true }));
      ring.scale.setScalar(cm(data.physics.marbleRadiusCm) * 3.4);
      ring.renderOrder = 9;
      ring.visible = false;
      this.scene.add(ring);
      return ring;
    });
  }

  /** Swaps in another track, and clears the old one out of graphics memory. */
  setTrack(track: Track): void {
    this.mark([]);
    if (this.view) {
      this.scene.remove(this.view.group);
      scrap(this.view.group);
    }
    const scenery = sceneryOf(track);
    this.view = buildTrackView(track, this.data.obstacles, scenery?.solids);
    this.scene.add(this.view.group);
    this.bounds.setFromObject(this.view.group);
    this.setRoom(track.place, scenery);
  }

  /** Repaints the marbles that change, so a player's own can take a starter's place. */
  setField(field: readonly MarbleDef[]): void {
    field.forEach((def, i) => {
      if (this.field[i] === def) return;
      this.field[i] = def;
      const ball = this.marbles[i]!.material as THREE.MeshPhysicalMaterial;
      const label = this.labels[i]!.material;
      ball.map?.dispose();
      label.map?.dispose();
      ball.map = marbleTexture(def.look);
      label.map = labelTexture(def.name, def.look.base);
    });
  }

  /** Lights up pieces of the track: the one selected, or one with a problem. */
  mark(pieces: { piece: number; color: string }[]): void {
    for (const m of this.marks) {
      m.mesh.material = m.was;
      m.now.dispose();
    }
    this.marks = [];
    for (const { piece, color } of pieces) {
      for (const mesh of this.partsOf(piece)) {
        if (this.marks.some((m) => m.mesh === mesh)) continue;
        const was = mesh.material as THREE.MeshStandardMaterial;
        const now = was.clone();
        now.emissive = new THREE.Color(color);
        now.emissiveIntensity = 0.45;
        mesh.material = now;
        this.marks.push({ mesh, was, now });
      }
    }
  }

  /** The middle of a piece. */
  middleOf(piece: number): THREE.Vector3 {
    const box = new THREE.Box3();
    for (const mesh of this.partsOf(piece)) box.expandByObject(mesh);
    return box.isEmpty() ? this.bounds.getCenter(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
  }

  /** The piece a ray hits first, or null. */
  pieceAlong(ray: THREE.Raycaster): number | null {
    const hit = ray.intersectObjects(this.view.group.children, true).find((h) => h.object.userData.piece !== undefined);
    return hit ? (hit.object.userData.piece as number) : null;
  }

  private partsOf(piece: number): THREE.Mesh[] {
    return this.view.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.userData.piece === piece);
  }

  /** Puts everything where the recording says it was at `seconds`. `firstArm` is the spinner the race counts from. */
  show(race: Race, seconds: number, firstArm = 0): void {
    const rec = race.recording;
    if (!rec) return;
    const arms = this.view.arms;
    const { racers } = race.setup;
    for (let k = 0; k < rec.bodies; k++) {
      // A test drop has one marble, so racers and marbles don't always line up.
      const i = k < racers.length ? this.field.findIndex((m) => m.id === racers[k]!.marble) : -1;
      const thing = i >= 0 ? this.marbles[i]! : arms[firstArm + k - racers.length]!;
      rec.pose(k, seconds, this.pose);
      const [x, y, z, qx, qy, qz, qw] = this.pose as [number, number, number, number, number, number, number];
      thing.position.set(x, y, z);
      thing.quaternion.set(qx, qy, qz, qw).normalize();
      if (i < 0) continue;
      this.labels[i]!.position.set(x, y + 0.2, z);
      this.rings[this.players.indexOf(i)]?.position.set(x, y, z);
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

  /** Rings each person's marble. */
  setPlayers(racers: number[]): void {
    this.players = racers;
    this.rings.forEach((r, k) => { r.visible = k < racers.length; });
  }

  setLabels(on: boolean): void {
    for (const l of this.labels) l.material.opacity = on ? 1 : 0;
  }

  hideMarble(i: number, hidden: boolean): void {
    this.marbles[i]!.visible = this.labels[i]!.visible = !hidden;
    const ring = this.rings[this.players.indexOf(i)];
    if (ring) ring.visible = !hidden;
  }

  /** Keeps the name signs one size on screen, however far the camera zooms in. */
  fitLabels(fov: number): void {
    const k = Math.tan(THREE.MathUtils.degToRad(fov / 2)) / Math.tan(THREE.MathUtils.degToRad(20));
    for (const l of this.labels) l.scale.set(LABEL_WIDTH * k, LABEL_WIDTH * k * 0.25, 1);
  }

  /** Draws with the name signs off, and without the marble the camera is riding on, then puts everything back. */
  drawWithout(signs: boolean, rider: number | null, draw: () => void): void {
    const own = rider === null ? [] : [this.marbles[rider]!, this.labels[rider]!, ...this.rings.slice(this.players.indexOf(rider), this.players.indexOf(rider) + 1)];
    const off: THREE.Object3D[] = [...(signs ? this.labels : []), ...own].filter((o) => o.visible);
    for (const o of off) o.visible = false;
    draw();
    for (const o of off) o.visible = true;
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
      label.scale.set(LABEL_WIDTH, LABEL_WIDTH * 0.25, 1);
      label.center.set(0.5, 0);
      label.renderOrder = 10;
      this.labels.push(label);
      this.scene.add(mesh, label);
    }
  }

  /** Puts up the furniture and the air of a place, or a table in the dark where a place has none yet. */
  private setRoom(place: string, scenery: Scenery | null): void {
    if (this.table) scrap(this.table);
    this.table?.removeFromParent();
    const air = new THREE.Color(scenery?.air ?? '#2a211b');
    this.scene.background = air;
    this.scene.fog = new THREE.Fog(air, ...(scenery?.fog ?? [26, 60]));
    this.floor.visible = !scenery;
    if (scenery) this.scene.add(this.table = buildScenery(scenery));
    else this.setTable(place);
  }

  private setTable(place: string): void {
    // Whole steps, so the table stays put while a track is being built.
    const size = this.bounds.getSize(new THREE.Vector3());
    const mid = this.bounds.getCenter(new THREE.Vector3());
    const step = (v: number): number => Math.ceil((v + 8) / 6) * 6;
    const color = TABLES[place] ?? TABLES.tabletop!;
    this.table = new THREE.Mesh(
      new THREE.BoxGeometry(step(size.x), 0.5, step(size.z)),
      new THREE.MeshStandardMaterial({ color, map: this.grain, roughness: 0.5 }),
    );
    this.table.position.set(Math.round(mid.x / 2) * 2, -0.25, Math.round(mid.z / 2) * 2);
    this.table.receiveShadow = true;
    this.scene.add(this.table);
  }

  private addFloor(): void {
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -7.4;
    this.scene.add(this.floor);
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
