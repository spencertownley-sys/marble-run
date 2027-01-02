/** The track builder: joins the draft, the automatic tester, the camera and the buttons. */
import type { BuilderActions, KitView } from './app/contract.ts';
import { Draft, KIT, LIMITS, nameOf, type Laid } from './app/draft.ts';
import { outlineOfPiece } from './app/outline.ts';
import type { Shelf } from './app/shelf.ts';
import { Tester } from './app/tester.ts';
import type { GameData } from './sim/data.ts';
import { cm } from './sim/pieces.ts';
import type { Rapier } from './sim/marble.ts';
import { Race } from './sim/race.ts';
import { BuilderPanel } from './ui/builder.ts';
import { BenchCamera } from './view/bench-camera.ts';
import type { Stage } from './view/stage.ts';

const SELECTED = '#f2b632';
const TROUBLE = '#ff2a1a';
const WOOD = '#d9a866';
/** Wait this long after a change before test-racing it, so quick building stays smooth. */
const SETTLE = 0.35;
/** Test racing gets this many milliseconds of each frame. */
const TEST_MS = 5;
const GATE_SECONDS = 0.18;
const FOLLOW_FROM = 5.5;
const LINGER = 1.2;

export interface WorkshopHooks {
  /** Race the track with this id. */
  race(id: string): void;
  leave(): void;
  download(name: string, text: string): void;
}

export class Workshop {
  private readonly stage: Stage;
  private readonly R: Rapier;
  private readonly data: GameData;
  private readonly shelf: Shelf;
  private readonly hooks: WorkshopHooks;
  private readonly panel: BuilderPanel;
  private readonly camera: BenchCamera;
  private readonly tester: Tester;
  private readonly actions: BuilderActions;
  private draft!: Draft;
  private laid!: Laid;
  private startHeight = 0;
  private settle = 0;
  private drop: { race: Race; seconds: number; over: number; back: number } | null = null;

  constructor(host: HTMLElement, stage: Stage, R: Rapier, data: GameData, shelf: Shelf, hooks: WorkshopHooks) {
    this.stage = stage;
    this.R = R;
    this.data = data;
    this.shelf = shelf;
    this.hooks = hooks;
    this.tester = new Tester(R, data, LIMITS.heightCm);
    const change = (act: (d: Draft) => void) => (): void => this.change(act);
    this.actions = {
      add: (id) => this.change((d) => d.add(id)),
      remove: change((d) => d.remove()),
      turn: change((d) => d.turn()),
      tilt: (way) => this.change((d) => d.tilt(way)),
      stretch: (way) => this.change((d) => d.stretch(way)),
      step: (by) => this.select(this.draft.selected + by),
      undo: change((d) => d.undo()),
      redo: change((d) => d.redo()),
      clear: change((d) => d.clear()),
      rename: (name) => {
        this.draft.rename(name);
        this.laid = { ...this.laid, text: this.draft.lay(this.data).text };
        this.keep();
      },
      test: () => (this.drop ? this.stopDrop() : this.startDrop()),
      race: () => {
        if (this.laid.problem) return;
        this.keep();
        this.hooks.race(this.draft.id);
      },
      saveFile: () => hooks.download(this.draft.name, this.fileText()),
      leave: () => {
        this.keep();
        this.hooks.leave();
      },
    };
    const kit: KitView[] = KIT.map((g) => ({
      name: g.name,
      kit: g.kit.map((k) => ({ id: k.id, name: k.name, color: k.color ?? (k.material === 'gravel' ? '#9a948a' : WOOD), outline: outlineOfPiece(k.type, k.settings) })),
    }));
    this.panel = new BuilderPanel(host, kit, this.actions);
    this.camera = new BenchCamera(stage, {
      chose: (piece) => this.select(piece),
      rightClicked: (piece) => {
        if (piece === 0 || piece >= this.draft.parts.length - 1) return;
        this.change((d) => { d.select(piece); d.remove(); });
      },
    });
  }

  get open(): boolean {
    return this.camera.on;
  }

  start(draft: Draft, aspect: number): void {
    this.draft = draft;
    this.camera.on = true;
    this.panel.show(true);
    this.stage.setPlayers([]);
    this.stage.setLabels(false);
    this.stage.setGate(0);
    this.hideMarbles();
    this.lay();
    this.camera.fit(aspect);
  }

  close(): void {
    this.stopDrop();
    this.tester.stop();
    this.camera.on = false;
    this.panel.show(false);
    this.stage.mark([]);
  }

  frame(dt: number, aspect: number): void {
    if (this.drop) this.playDrop(dt);
    else this.check(dt);
    this.camera.update(dt, aspect);
    this.tell();
    this.camera.render();
  }

  /** True if the key did something here. */
  key(e: KeyboardEvent): boolean {
    const a = this.actions;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' && !e.shiftKey) a.undo();
      else if (k === 'y' || k === 'z') a.redo();
      else return false;
      return true;
    }
    const keys: Record<string, () => void> = {
      q: a.turn, e: a.turn, f: () => a.tilt(1), r: () => a.tilt(-1), '+': () => a.stretch(1), '=': () => a.stretch(1), '-': () => a.stretch(-1),
      arrowleft: () => a.step(-1), arrowright: () => a.step(1), delete: a.remove, backspace: a.remove, ' ': a.test,
      escape: () => (this.drop ? this.stopDrop() : a.leave()),
    };
    if (!keys[k]) return false;
    keys[k]();
    return true;
  }

  /** For the browser check. */
  get state(): { pieces: number; selected: number; problem: string | null; blocked: boolean; checking: boolean; seconds: number | null; testing: boolean } {
    const { problem, seconds } = this.tester.report;
    return {
      pieces: this.draft.parts.length, selected: this.draft.selected, problem: (this.laid.problem ?? problem)?.say ?? null, blocked: this.laid.problem !== null,
      checking: this.checking, seconds, testing: this.drop !== null,
    };
  }

  private get checking(): boolean {
    return !this.laid.problem && (this.settle > 0 || this.tester.report.busy);
  }

  private change(act: (d: Draft) => void): void {
    this.stopDrop();
    const was = this.draft.parts;
    const before = JSON.stringify(was);
    act(this.draft);
    if (JSON.stringify(this.draft.parts) !== before) this.lay();
    this.focus();
  }

  private select(piece: number): void {
    this.stopDrop();
    this.draft.select(piece);
    this.focus();
  }

  private lay(): void {
    this.tester.stop();
    const had = this.laid?.track;
    this.laid = this.draft.lay(this.data);
    const { track, problem } = this.laid;
    if (!track) return;
    this.stage.setTrack(track);
    const height = cm(track.pieces[0]!.pos[2]);
    if (had) this.camera.lift(height - this.startHeight);
    this.startHeight = height;
    this.settle = problem ? 0 : SETTLE;
    this.tester.report = { busy: false, problem: null, seconds: null, tier: null, leadChanges: null };
    this.keep();
  }

  private focus(): void {
    this.camera.goTo(this.stage.middleOf(this.draft.selected));
    this.mark();
  }

  private mark(): void {
    const trouble = this.laid.problem ?? this.tester.report.problem;
    this.stage.mark([
      ...(trouble ? [{ piece: trouble.piece, color: TROUBLE }] : []),
      { piece: this.draft.selected, color: SELECTED },
    ]);
  }

  private check(dt: number): void {
    if (this.settle > 0) {
      this.settle -= dt;
      if (this.settle <= 0 && this.laid.track) this.tester.start(this.laid.track);
      return;
    }
    if (!this.tester.report.busy) return;
    this.tester.work(TEST_MS, () => performance.now());
    if (this.tester.report.busy) return;
    this.mark();
    this.keep();
  }

  /** The track file, with what the test races found. */
  private fileText(): string {
    const { seconds, leadChanges } = this.tester.report;
    const raw = JSON.parse(this.laid.text) as object;
    return JSON.stringify(seconds === null ? raw : { ...raw, test: { typicalSeconds: Math.round(seconds * 10) / 10, leadChanges } }, null, 1);
  }

  /** Saves as you go. A track that can't be laid is never saved over one that could. */
  private keep(): void {
    if (this.laid.track) this.shelf.put({ id: this.draft.id, name: this.draft.name, text: this.fileText() });
  }

  private startDrop(): void {
    const { track, problem } = this.laid;
    if (!track || problem) return;
    this.tester.stop();
    const marble = this.data.marbles[0]!;
    const from = this.draft.selected;
    const race = new Race(this.R, this.data, track, { seed: 1, racers: [{ name: marble.name, marble: marble.id }], record: true, from });
    this.drop = { race, seconds: 0, over: 0, back: this.camera.distance };
    this.stage.hideMarble(0, false);
    this.stage.setPlayers([0]);
  }

  private playDrop(dt: number): void {
    const d = this.drop!;
    d.seconds += dt;
    while (!d.race.done && d.race.time < d.seconds) d.race.step();
    this.stage.show(d.race, Math.min(d.seconds, d.race.time));
    this.stage.setGate(Math.min(1, d.seconds / GATE_SECONDS));
    this.camera.goTo(this.stage.marbles[0]!.position, Math.min(d.back, FOLLOW_FROM));
    if (d.race.done) d.over += dt;
    if (d.over > LINGER) this.stopDrop();
  }

  private stopDrop(): void {
    if (!this.drop) return;
    this.drop.race.dispose();
    const { back } = this.drop;
    this.drop = null;
    this.stage.setPlayers([]);
    this.stage.setGate(0);
    this.hideMarbles();
    this.camera.goTo(this.stage.middleOf(this.draft.selected), back);
    if (this.tester.report.seconds === null && !this.tester.report.problem) this.settle = SETTLE;
  }

  private hideMarbles(): void {
    this.data.marbles.forEach((_, i) => this.stage.hideMarble(i, true));
  }

  private tell(): void {
    const { draft, laid, tester: { report } } = this;
    const piece = draft.parts[draft.selected]!;
    this.panel.update({
      name: draft.name, piece: nameOf(piece), at: draft.selected + 1, count: draft.parts.length,
      canTurn: draft.canTurn, canRemove: draft.canRemove, sizeWord: draft.sizeWord,
      canUndo: draft.canUndo, canRedo: draft.canRedo, full: draft.full,
      problem: (laid.problem ?? report.problem)?.say ?? null, blocked: laid.problem !== null, checking: this.checking,
      seconds: report.seconds, tier: report.tier, testing: this.drop !== null, keeps: this.shelf.keeps,
    });
  }
}
