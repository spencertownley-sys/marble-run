/** The race as live TV: a directed main view plus small windows. main.ts tells it what is happening, once a frame. */
import type { BroadcastApi, Layout, ViewState, WindowFrame } from '../app/contract.ts';
import type { Track } from '../sim/track.ts';
import { Crew } from './crew.ts';
import { Budget, coveredBy, coveredByHud, windowBoxes, windowsFor } from './layout.ts';
import type { Stage } from './stage.ts';
import { Windows } from './windows.ts';

export class Broadcast implements BroadcastApi {
  layout: Layout = 'broadcast';
  windows: WindowFrame[] = [];
  readonly crew: Crew;
  private readonly stage: Stage;
  private readonly small: Windows;
  private readonly budget = new Budget(1);
  private screen = 0;
  private players = 1;
  private width = 1280;
  private height = 720;

  constructor(stage: Stage, track: Track, seed: number) {
    this.stage = stage;
    this.crew = new Crew(stage, track, seed);
    this.small = new Windows(stage);
    this.resize(this.width, this.height, 1);
  }

  get mainName(): string {
    return this.crew.mainName;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.crew.aspect = this.width / this.height;
    this.small.resize(this.width, this.height);
    // While paused nothing calls update, so the picture has to change shape here.
    this.crew.main.camera.aspect = this.crew.aspect;
    this.crew.main.camera.updateProjectionMatrix();
    const boxes = windowBoxes(this.width, this.height, this.windows.length);
    this.windows = this.windows.map((w, i) => ({ ...w, ...boxes[i]! }));
    if (pixelRatio === this.screen) return;
    this.screen = pixelRatio;
    this.budget.screen(pixelRatio);
    this.stage.renderer.setPixelRatio(this.budget.ratio);
  }

  reset(seed: number): void {
    this.crew.reset(seed);
    this.budget.restart();
    this.small.clear();
    this.windows = [];
  }

  /** Gives back the small windows' graphics memory. Call before making another for the next track. */
  dispose(): void {
    this.small.dispose();
  }

  next(): void {
    this.crew.next();
  }

  cycleLayout(): void {
    if (this.players > 1) return;
    this.layout = this.layout === 'broadcast' ? 'big' : 'broadcast';
    // Asking for the windows back is worth another try, even if they were too slow before.
    this.budget.allowed = 2;
    this.small.clear();
  }

  swap(index: number): void {
    this.crew.swap(index);
    this.small.clear();
  }

  update(state: ViewState): void {
    this.players = state.players.length;
    if (state.phase === 'racing') this.budget.watch(state.dt);
    const { renderer } = this.stage;
    if (renderer.getPixelRatio() !== this.budget.ratio) renderer.setPixelRatio(this.budget.ratio);
    this.crew.wanted = windowsFor(this.layout, this.budget.allowed, this.players);
    this.crew.scout.covered = [
      ...coveredBy(this.windows, this.width, this.height), ...coveredByHud(this.width, this.height),
    ];
    this.crew.update(state);
    this.small.tick(state.dt);
    const views = this.crew.windows;
    const boxes = windowBoxes(this.width, this.height, views.length);
    if (views.length > this.windows.length) this.small.clear();
    this.windows = views.map((v, i) => ({ index: v.index, name: v.name, ...boxes[i]! }));
  }

  render(): void {
    const { renderer, scene } = this.stage;
    const { main, mainEye } = this.crew;
    this.stage.lightAt(main.look);
    this.stage.fitLabels(main.camera.fov);
    this.stage.drawWithout(false, mainEye, () => renderer.render(scene, main.camera));
    this.small.render(this.crew.windows, this.windows);
  }
}
