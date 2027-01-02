/** Draws the small windows: each into its own small picture, in turns, then onto the screen over the main view. */
import * as THREE from 'three';
import type { Box } from './layout.ts';
import type { Stage } from './stage.ts';

const LARGEST = 640;
/** Each window is drawn at most this often. */
const EVERY = 1 / 30;
/** Frames don't land exactly on time, so allow a little early. */
const SLACK = 0.004;

export interface SmallView {
  camera: THREE.PerspectiveCamera;
  eye: number | null;
}

/** The picture already has its final colors, so copy it as it is. */
const copyMaterial = (map: THREE.Texture): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D map; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(map, at).rgb, 1.0); }',
  depthTest: false, depthWrite: false, toneMapped: false,
});

interface Pane {
  target: THREE.WebGLRenderTarget;
  quad: THREE.Mesh;
  age: number;
}

export class Windows {
  private readonly stage: Stage;
  private readonly panes: Pane[] = [];
  private readonly scene = new THREE.Scene();
  private readonly screen = new THREE.OrthographicCamera(0, 1, 0, -1, -1, 1);

  constructor(stage: Stage) {
    this.stage = stage;
  }

  resize(width: number, height: number): void {
    this.screen.right = width;
    this.screen.bottom = -height;
    this.screen.updateProjectionMatrix();
  }

  tick(dt: number): void {
    for (const p of this.panes) p.age += dt;
  }

  /** Nothing in the pictures is worth keeping: draw each one again before showing it. */
  clear(): void {
    for (const p of this.panes) p.age = Infinity;
  }

  dispose(): void {
    for (const { target, quad } of this.panes.splice(0)) {
      target.dispose();
      quad.geometry.dispose();
      (quad.material as THREE.Material).dispose();
      quad.removeFromParent();
    }
  }

  render(views: SmallView[], boxes: Box[]): void {
    this.scene.children.forEach((q, i) => { q.visible = i < views.length; });
    if (views.length === 0) return;
    while (this.panes.length < views.length) this.add();
    const { renderer } = this.stage;
    renderer.shadowMap.autoUpdate = false;
    const live = this.panes.slice(0, views.length);
    // New pictures straight away. After that, one a frame: whichever has waited longest.
    const waiting = live.filter((p) => p.age >= EVERY - SLACK).sort((a, b) => b.age - a.age);
    const turn = waiting.filter((p, i) => i === 0 || p.age === Infinity);
    for (const pane of turn) this.draw(pane, views[this.panes.indexOf(pane)]!, boxes[this.panes.indexOf(pane)]!);

    live.forEach(({ quad }, i) => {
      const b = boxes[i]!;
      quad.position.set(b.x + b.width / 2, -b.y - b.height / 2, 0);
      quad.scale.set(b.width, b.height, 1);
    });
    renderer.autoClear = false;
    renderer.render(this.scene, this.screen);
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = true;
  }

  private draw(pane: Pane, view: SmallView, box: Box): void {
    const { renderer, scene } = this.stage;
    const width = Math.min(LARGEST, Math.round(box.width * renderer.getPixelRatio()));
    pane.target.setSize(width, Math.round((width * 9) / 16));
    renderer.setRenderTarget(pane.target);
    this.stage.drawWithout(true, view.eye, () => renderer.render(scene, view.camera));
    renderer.setRenderTarget(null);
    pane.age = 0;
  }

  private add(): void {
    const target = new THREE.WebGLRenderTarget(LARGEST, (LARGEST * 9) / 16, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
    // Three.js skips tone mapping and screen color when drawing to a texture, unless the texture stands in for a screen.
    // This flag says it does, so windows match the main view exactly and need no second set of shaders.
    Object.assign(target, { isXRRenderTarget: true });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), copyMaterial(target.texture));
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.panes.push({ target, quad, age: Infinity });
  }
}
