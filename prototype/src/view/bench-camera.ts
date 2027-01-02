/** The builder's camera: drag to look around, scroll to zoom, right-drag to slide. Clicks that don't move pick a piece. */
import * as THREE from 'three';
import type { V3 } from '../sim/dmath.ts';
import { cm, toWorld } from '../sim/pieces.ts';
import type { Stage } from './stage.ts';

const NEAREST = 2;
const FARTHEST = 60;
/** Pixels a press may wander and still be a click. */
const STILL = 5;
/** How far up the picture moves to clear the tray, as a share of its height. */
const TRAY = 0.11;
const LOWEST = 0.12;
const STEEPEST = 1.5;

export interface BenchClicks {
  /** Left-clicked a piece. */
  chose(piece: number): void;
  /** Right-clicked a piece. */
  rightClicked(piece: number): void;
  /** The pointer is somewhere new, in page pixels. */
  moved(x: number, y: number): void;
  /** Clicked anywhere, before asking which piece. True if that did something. */
  clicked(x: number, y: number): boolean;
  /** Right-clicked anywhere, before asking which piece. True if that did something. */
  dropped(): boolean;
  /** Began to drag a piece. True to take the drag, or the camera turns instead. */
  grabbed(piece: number, x: number, y: number): boolean;
  /** Dragging what was grabbed. `up` is how many pixels it went up with Shift held, or null without it. */
  dragged(x: number, y: number, up: number | null): void;
  /** Let go. `drop` is false if the drag was called off. */
  released(drop: boolean): void;
}

export class BenchCamera {
  private active = false;
  readonly camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 200);
  private readonly stage: Stage;
  private readonly look = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private turn = 0.5;
  private tilt = 0.75;
  private far = 12;
  private wantFar = 12;
  private press: { x: number; y: number; id: number; moved: boolean; slide: boolean; carry: boolean } | null = null;

  constructor(stage: Stage, clicks: BenchClicks) {
    this.stage = stage;
    const canvas = stage.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.on || this.press) return;
      this.press = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, slide: e.button !== 0 || e.shiftKey, carry: false };
      clicks.moved(e.clientX, e.clientY);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.press;
      if (this.on && !p) clicks.moved(e.clientX, e.clientY);
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!p.moved && Math.hypot(dx, dy) < STILL) return;
      if (!p.moved && !(e.buttons & 2)) {
        const piece = this.pieceAt(p.x, p.y);
        p.carry = piece !== null && clicks.grabbed(piece, p.x, p.y);
      }
      p.moved = true;
      p.x = e.clientX;
      p.y = e.clientY;
      if (p.carry) clicks.dragged(e.clientX, e.clientY, e.shiftKey ? -dy : null);
      else if (p.slide) this.slide(dx, dy);
      else {
        this.turn += dx * 0.006;
        this.tilt = THREE.MathUtils.clamp(this.tilt + dy * 0.005, LOWEST, STEEPEST);
      }
    });
    const up = (e: PointerEvent): void => {
      const p = this.press;
      if (!p || e.pointerId !== p.id) return;
      this.press = null;
      if (p.carry) clicks.released(e.type === 'pointerup');
      if (p.moved || e.type === 'pointercancel') return;
      if (e.button === 0 && clicks.clicked(e.clientX, e.clientY)) return;
      if (e.button === 2 && clicks.dropped()) return;
      const piece = this.pieceAt(e.clientX, e.clientY);
      if (piece === null) return;
      if (e.button === 2) clicks.rightClicked(piece);
      else clicks.chose(piece);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      if (!this.on) return;
      e.preventDefault();
      this.wantFar = THREE.MathUtils.clamp(this.wantFar * Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0016), NEAREST, FARTHEST);
    }, { passive: false });
  }

  get on(): boolean {
    return this.active;
  }

  /** Where the pointer touches a level `height` above the table, in track-file centimeters. Null if it points at the far wall. */
  spotAt(x: number, y: number, height: number): V3 | null {
    const { origin, direction } = this.rayAt(x, y).ray;
    const t = (cm(height) - origin.y) / direction.y;
    if (!(t > 0) || t > FARTHEST * 1.5) return null;
    return [(origin.x + direction.x * t) / cm(1), -(origin.z + direction.z * t) / cm(1), height];
  }

  /** How far a point in the room is from the pointer, in pixels. */
  pixelsFrom(x: number, y: number, at: V3): number {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector3(...toWorld(at)).project(this.camera);
    return p.z > 1 ? Infinity : Math.hypot(r.left + ((p.x + 1) / 2) * r.width - x, r.top + ((1 - p.y) / 2) * r.height - y);
  }

  /** Centimeters one pixel covers, near the middle of the picture. */
  get cmPerPixel(): number {
    const tall = this.stage.renderer.domElement.getBoundingClientRect().height;
    return (2 * this.far * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / tall / cm(1);
  }

  /** A press that began before the builder closed, or opened, counts for nothing. */
  set on(on: boolean) {
    this.active = on;
    this.press = null;
  }

  /** Steps back until the whole track fits between the top bar and the tray. */
  fit(aspect: number): void {
    const { min, max } = this.stage.bounds;
    this.stage.bounds.getCenter(this.want);
    this.look.copy(this.want);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new THREE.Vector3(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z));
    for (this.far = 6; this.far < FARTHEST; this.far *= 1.06) {
      this.wantFar = this.far;
      this.update(0, aspect);
      this.camera.updateMatrixWorld();
      if (corners.every((c) => { const p = c.clone().project(this.camera); return Math.abs(p.x) < 0.94 && p.y < 0.7 && p.y > -0.48; })) break;
    }
    this.wantFar = this.far;
  }

  /** Glides over to a point. */
  goTo(p: THREE.Vector3, near?: number): void {
    this.want.copy(p);
    if (near) this.wantFar = near;
  }

  get distance(): number {
    return this.wantFar;
  }

  /** The whole track moved up or down, so go with it and nothing seems to jump. */
  lift(by: number): void {
    this.look.y += by;
    this.want.y += by;
  }

  update(dt: number, aspect: number): void {
    const k = 1 - Math.exp(-dt * 7);
    this.look.lerp(this.want, k);
    this.far += (this.wantFar - this.far) * k;
    const flat = Math.cos(this.tilt) * this.far;
    this.camera.position.set(this.look.x + Math.sin(this.turn) * flat, Math.max(0.15, this.look.y + Math.sin(this.tilt) * this.far), this.look.z + Math.cos(this.turn) * flat);
    this.camera.aspect = aspect;
    this.camera.lookAt(this.look);
    // Slide the picture up, so what you look at sits in the middle of the space above the tray of pieces.
    this.camera.setViewOffset(aspect, 1, 0, TRAY, aspect, 1);
  }

  render(): void {
    const { renderer, scene } = this.stage;
    this.stage.lightAt(this.look);
    this.stage.fitLabels(this.camera.fov);
    // From far back, the dark of the room would swallow the track.
    const fog = scene.fog;
    scene.fog = null;
    renderer.render(scene, this.camera);
    scene.fog = fog;
  }

  private slide(dx: number, dy: number): void {
    const k = this.far * 0.0011;
    const right = new THREE.Vector3(Math.cos(this.turn), 0, -Math.sin(this.turn));
    const back = new THREE.Vector3(Math.sin(this.turn), 0, Math.cos(this.turn));
    for (const v of [this.look, this.want]) v.addScaledVector(right, -dx * k).addScaledVector(back, -dy * k);
  }

  private pieceAt(x: number, y: number): number | null {
    return this.stage.pieceAlong(this.rayAt(x, y));
  }

  private rayAt(x: number, y: number): THREE.Raycaster {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    return ray;
  }
}
