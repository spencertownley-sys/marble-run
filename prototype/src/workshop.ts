/** The track builder: joins the draft, the automatic tester, the camera and the buttons. */
import type { BuilderActions, KitView } from './app/contract.ts';
import type { Draft } from './app/draft.ts';
import { docked, FreeDraft, overTable, shapeOfKit, type End, type Shape, type Spot } from './app/free.ts';
import type { Laid, Making } from './app/making.ts';
import { outlineOfPiece } from './app/outline.ts';
import { KIT, LIMITS, nameOf, PUT_AT } from './app/parts.ts';
import type { Shelf } from './app/shelf.ts';
import { Tester } from './app/tester.ts';
import type { GameData } from './sim/data.ts';
import { cm } from './sim/pieces.ts';
import type { Rapier } from './sim/marble.ts';
import { Race } from './sim/race.ts';
import { TrackError } from './sim/track.ts';
import { BuilderPanel } from './ui/builder.ts';
import { BenchCamera } from './view/bench-camera.ts';
import { BenchMarks } from './view/bench-marks.ts';
import type { Stage } from './view/stage.ts';

const SELECTED = '#f2b632';
const TROUBLE = '#ff2a1a';
const WOOD = '#d9a866';
/** Wait this long after a change before test-racing it, so quick building stays smooth. */
const SETTLE = 0.35;
/** Keys that may be held down. Anything else counts once a press. */
const HOLD = new Set(['f', 'r', '+', '=', '-', 'arrowleft', 'arrowright', 'pageup', 'pagedown', '[', ']']);
/** Keys that still work with a piece in hand. */
const HAND_KEYS = new Set(['q', 'e', 'pageup', 'pagedown', 'escape', ' ']);
/** Test racing gets this many milliseconds of each frame. */
const TEST_MS = 5;
const GATE_SECONDS = 0.18;
const FOLLOW_FROM = 5.5;
const LINGER = 1.2;
/** Free building moves in steps, so things line up by eye. */
const GRID = 5;
const SPIN = 15;
const RAISE = 5;
/** This many pixels from a green end, a piece joins it. */
const NEAR = 44;

/** What free building has in hand: a new piece from the tray, or a run being dragged. */
interface Hand {
  kit: string | null;
  run: number | null;
  shape: Shape;
  spot: Spot;
  /** From the pointer to where the run starts. */
  offset: [number, number];
  end: End | null;
  /** False until the pointer has been over the room. */
  seen: boolean;
}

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
  private readonly marks: BenchMarks;
  private draft!: Draft | FreeDraft;
  private hand: Hand | null = null;
  private pointer = { x: 0, y: 0 };
  /** The height a run is held at, which is the height of the piece that was grabbed. */
  private grabbedAt = 0;
  /** The height and heading new pieces are put at. */
  private last = { height: PUT_AT, yaw: 0 };
  private laid!: Laid;
  private startHeight = 0;
  private settle = 0;
  /** Why the last change was taken back, until the next one. */
  private refused: string | null = null;
  /** A new track is only worth saving once something is done to it. */
  private touched = false;
  private drop: { race: Race; seconds: number; over: number; back: number; arms: number; until: number } | null = null;

  constructor(host: HTMLElement, stage: Stage, R: Rapier, data: GameData, shelf: Shelf, hooks: WorkshopHooks) {
    this.stage = stage;
    this.R = R;
    this.data = data;
    this.shelf = shelf;
    this.hooks = hooks;
    this.tester = new Tester(R, data, LIMITS.heightCm);
    const change = (act: (d: Draft | FreeDraft) => void) => (): void => this.change(act);
    this.actions = {
      add: (id) => this.pick(id),
      remove: change((d) => d.remove()),
      turn: change((d) => d.turn()),
      tilt: (way) => this.change((d) => d.tilt(way)),
      stretch: (way) => this.change((d) => d.stretch(way)),
      step: (by) => this.select(this.draft.selected + by),
      spin: (way) => this.spin(way),
      raise: (way) => this.raise(way),
      bend: (way) => this.change((d) => d.bend(way)),
      cut: () => this.freely((d) => d.cutHere()),
      join: () => this.join(),
      free: () => {
        if (this.draft.kind === 'free' || !this.laid.track) return;
        this.stopDrop();
        const { selected, id, name } = this.draft;
        let next: FreeDraft;
        try {
          next = FreeDraft.open(id, this.laid.text, this.data);
        } catch (e) {
          if (!(e instanceof TrackError)) throw e;
          this.refused = e.message;
          return;
        }
        // There is no way back to snapping, so the snapped track stays as it was and this is a copy.
        if (this.shelf.get(id)) {
          next.id = crypto.randomUUID();
          next.name = this.shelf.freeName(name);
        }
        this.draft = next;
        this.draft.select(selected);
        this.touched = true;
        this.show(this.draft.lay(this.data), true);
        this.focus();
      },
      undo: change((d) => d.undo()),
      redo: change((d) => d.redo()),
      clear: change((d) => d.clear()),
      rename: (name) => {
        this.draft.rename(name);
        this.touched = true;
        this.write();
      },
      test: () => (this.drop ? this.stopDrop() : this.startDrop()),
      race: () => {
        if (this.laid.problem || !this.laid.course) return;
        this.touched = true;
        this.keep();
        this.hooks.race(this.draft.id);
      },
      saveFile: () => hooks.download(this.draft.name, this.laid.text),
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
    this.marks = new BenchMarks(stage);
    this.camera = new BenchCamera(stage, {
      chose: (piece) => this.select(piece),
      rightClicked: (piece) => {
        this.draft.select(piece);
        // The finish line of a snapped track can't be selected, so check it is the one that was clicked.
        if (this.draft.selected === piece && this.draft.canRemove) this.change((d) => d.remove());
        else this.focus();
      },
      moved: (x, y) => this.point(x, y),
      clicked: (x, y) => {
        if (!this.hand) return false;
        this.point(x, y);
        this.putDown();
        return true;
      },
      dropped: () => {
        if (!this.hand) return false;
        this.letGo();
        return true;
      },
      grabbed: (piece, x, y) => this.grab(piece, x, y),
      dragged: (x, y, up) => this.drag(x, y, up),
      released: (drop) => (drop ? this.putDown() : this.letGo()),
    });
  }

  get open(): boolean {
    return this.camera.on;
  }

  /** `fresh` is a track nobody has changed yet, which isn't saved until they do. */
  start(draft: Draft | FreeDraft, aspect: number, fresh: boolean): void {
    this.draft = draft;
    this.touched = !fresh;
    this.refused = null;
    this.camera.on = true;
    this.panel.show(true);
    this.stage.setField(this.data.marbles);
    this.stage.setPlayers([]);
    this.stage.setLabels(false);
    this.stage.setGate(0);
    this.hideMarbles();
    this.hand = null;
    this.last = { height: PUT_AT, yaw: 0 };
    this.show(draft.lay(this.data), false);
    this.camera.fit(aspect);
  }

  close(): void {
    this.stopDrop();
    this.letGo();
    this.marks.clear();
    this.tester.stop();
    this.camera.on = false;
    this.panel.show(false);
    this.stage.mark([]);
  }

  frame(dt: number, aspect: number): void {
    if (this.drop) this.playDrop(dt);
    else this.check(dt);
    this.camera.update(dt, aspect);
    this.marks.update(this.camera.camera.position);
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
      escape: () => (this.drop ? this.stopDrop() : this.hand ? this.letGo() : a.leave()),
    };
    if (this.draft.kind === 'free') {
      Object.assign(keys, {
        q: () => a.spin(1), e: () => a.spin(-1), t: a.turn, pageup: () => a.raise(1), pagedown: () => a.raise(-1),
        ']': () => a.bend(1), '[': () => a.bend(-1), j: a.join, x: a.cut,
      });
    }
    if (!keys[k]) return false;
    // With a piece in hand, keys are about that piece. Nothing on the table changes.
    if (this.hand && !HAND_KEYS.has(k)) {
      if (k === 'delete' || k === 'backspace') this.letGo();
      return true;
    }
    if (!e.repeat || HOLD.has(k)) keys[k]();
    return true;
  }

  /** For the browser check. */
  get state(): { pieces: number; selected: number; problem: string | null; blocked: boolean; checking: boolean; seconds: number | null; testing: boolean; kind: string; holding: boolean; joining: boolean; raceable: boolean; ends: number } {
    const { problem, seconds } = this.tester.report;
    return {
      pieces: this.draft.all.length, selected: this.draft.selected, problem: this.refused ?? (this.laid.problem ?? problem)?.say ?? null, blocked: this.laid.problem !== null,
      checking: this.checking, seconds, testing: this.drop !== null,
      kind: this.draft.kind, holding: this.hand !== null, joining: Boolean(this.hand?.end), raceable: this.laid.course !== null, ends: this.draft.kind === 'free' ? this.draft.ends().length : 0,
    };
  }

  private get checking(): boolean {
    return !this.laid.problem && this.laid.course !== null && (this.settle > 0 || this.tester.report.busy);
  }

  /** A change only free building has. */
  private freely(act: (d: FreeDraft) => void): void {
    this.change((d) => { if (d.kind === 'free') act(d); });
  }

  private change(act: (d: Draft | FreeDraft) => void): void {
    this.stopDrop();
    this.letGo();
    const { laid, refused } = (this.draft as Making).attempt(act as (d: Making) => void, this.data);
    this.refused = refused && `That change was undone. ${refused}`;
    if (laid) {
      this.touched = true;
      this.show(laid, true);
    }
    this.focus();
  }

  /** Snapping adds a piece at once. Free building hands it over to be put somewhere, and a second press adds it on the end. */
  private pick(kit: string): void {
    const { draft } = this;
    if (draft.kind === 'snap' || this.hand?.kit === kit) {
      this.change((d) => d.add(kit));
      return;
    }
    if (draft.full) return;
    this.stopDrop();
    this.refused = null;
    const shape = shapeOfKit(kit);
    this.hand = { kit, run: null, shape, spot: { at: [0, 0, this.last.height], yaw: this.last.yaw }, offset: [0, 0], end: null, seen: false };
    this.marks.hold(shape.sections);
    this.showEnds();
  }

  private grab(piece: number, x: number, y: number): boolean {
    const { draft } = this;
    if (draft.kind !== 'free' || this.hand) return false;
    this.stopDrop();
    draft.select(piece);
    this.refused = null;
    this.mark();
    const run = draft.runOf(piece);
    const spot = draft.spotOf(run);
    const from = this.camera.spotAt(x, y, this.laid.track!.pieces[piece]!.pos[2]);
    if (!from) return false;
    const shape = draft.shapeOfRun(run);
    this.hand = { kit: null, run, shape, spot, offset: [spot.at[0] - from[0], spot.at[1] - from[1]], end: null, seen: true };
    this.grabbedAt = from[2];
    this.marks.hold(shape.sections);
    this.marks.place(spot.at, spot.yaw, false);
    this.showEnds();
    return true;
  }

  private drag(x: number, y: number, up: number | null): void {
    const { hand } = this;
    if (!hand) return;
    if (up === null) {
      this.point(x, y);
      return;
    }
    const by = up * this.camera.cmPerPixel;
    const height = overTable(hand.spot.at[2] + by, hand.shape);
    this.grabbedAt += height - hand.spot.at[2];
    hand.spot = { ...hand.spot, at: [hand.spot.at[0], hand.spot.at[1], height] };
    // Keep hold of it in the same place once Shift is let go.
    const from = this.camera.spotAt(x, y, this.grabbedAt);
    if (from) hand.offset = [hand.spot.at[0] - from[0], hand.spot.at[1] - from[1]];
    hand.end = null;
    this.marks.place(hand.spot.at, hand.spot.yaw, false);
    this.showEnds();
  }

  /** Moves what is in hand to the pointer, or onto an open end close to it. */
  private point(x: number, y: number): void {
    this.pointer = { x, y };
    const { hand, draft } = this;
    if (!hand || draft.kind !== 'free') return;
    hand.seen = true;
    const level = hand.run === null ? hand.spot.at[2] : this.grabbedAt;
    const on = this.camera.spotAt(x, y, level);
    if (on) {
      const grid = hand.run === null ? GRID : 1;
      const round = (v: number): number => Math.round(v / grid) * grid;
      hand.spot = { ...hand.spot, at: [round(on[0] + hand.offset[0]), round(on[1] + hand.offset[1]), overTable(hand.spot.at[2], hand.shape)] };
    }
    // A dragged run joins by its own two ends. A new piece joins where the pointer is.
    const close = (e: End): number => {
      const pointed = this.camera.pixelsFrom(x, y, e.at);
      if (hand.run === null) return pointed;
      const to = docked(hand.shape.exit, e).at;
      const now = hand.spot.at;
      return Math.min(pointed, Math.hypot(to[0] - now[0], to[1] - now[1], to[2] - now[2]) / this.camera.cmPerPixel);
    };
    const best = draft.endsFor(hand.run).map((e) => ({ e, far: close(e) })).sort((a, b) => a.far - b.far)[0];
    hand.end = best && best.far < NEAR ? best.e : null;
    const spot = hand.end ? docked(hand.shape.exit, hand.end) : hand.spot;
    this.marks.place(spot.at, spot.yaw, hand.end !== null);
    this.showEnds();
  }

  /** Puts down what is in hand, where it shows. */
  private putDown(): void {
    const { hand } = this;
    if (!hand?.seen) return;
    const { kit, run, spot, end } = hand;
    if (kit !== null && !end) this.last = { height: spot.at[2], yaw: spot.yaw };
    this.freely((d) => {
      if (kit !== null) {
        if (end) d.attach(kit, end);
        else d.put(kit, spot);
      } else if (run !== null) {
        if (end) d.dock(run, end);
        else d.carry(run, spot);
      }
    });
    this.last.height = this.laid.track!.pieces[this.draft.selected]!.pos[2];
  }

  private letGo(): void {
    if (!this.hand) return;
    this.hand = null;
    this.marks.hold(null);
    this.showEnds();
  }

  private showEnds(): void {
    const { draft, hand } = this;
    if (draft.kind !== 'free') {
      this.marks.clear();
      return;
    }
    const ends = draft.endsFor(hand ? hand.run : null);
    this.marks.setEnds(ends, hand?.end ? ends.findIndex((e) => e.run === hand.end!.run && e.kind === hand.end!.kind) : -1);
  }

  private spin(way: 1 | -1): void {
    const { hand } = this;
    if (!hand) {
      this.freely((d) => d.spin(way * SPIN));
      return;
    }
    hand.spot = { ...hand.spot, yaw: (hand.spot.yaw + way * SPIN) % 360 };
    if (hand.seen) this.point(this.pointer.x, this.pointer.y);
  }

  private raise(way: 1 | -1): void {
    const { hand } = this;
    if (!hand) {
      this.freely((d) => d.raise(way * RAISE));
      return;
    }
    const [x, y, z] = hand.spot.at;
    const height = Math.min(LIMITS.heightCm, overTable(z + way * RAISE, hand.shape));
    this.grabbedAt += height - z;
    hand.spot = { ...hand.spot, at: [x, y, height] };
    if (hand.seen) this.point(this.pointer.x, this.pointer.y);
  }

  private join(): void {
    const { draft } = this;
    if (draft.kind !== 'free' || !draft.canBridge) return;
    const gap = draft.bridge(this.data);
    if (typeof gap !== 'string') {
      this.freely((d) => d.fill(gap));
      return;
    }
    this.letGo();
    this.refused = gap;
  }

  private select(piece: number): void {
    this.stopDrop();
    this.letGo();
    this.refused = null;
    this.draft.select(piece);
    this.focus();
  }

  private show(laid: Laid, changed: boolean): void {
    this.tester.stop();
    this.laid = laid;
    const { track, problem } = laid;
    if (!track) return;
    this.stage.setTrack(track);
    const height = cm(track.pieces[0]!.pos[2]);
    // Snapping raises the gate as the track grows. Free building leaves things where they are.
    if (changed && this.draft.kind === 'snap') this.camera.lift(height - this.startHeight);
    this.startHeight = height;
    this.settle = problem || !laid.course ? 0 : SETTLE;
    this.showEnds();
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
      if (this.settle <= 0 && this.laid.course) this.tester.start(this.laid.course);
      return;
    }
    if (!this.tester.report.busy) return;
    this.tester.work(TEST_MS, () => performance.now());
    const { busy, seconds, leadChanges } = this.tester.report;
    if (busy) return;
    this.mark();
    if (seconds === null) return;
    this.draft.measured(seconds, leadChanges ?? 0);
    this.write();
  }

  /** Writes the track file again after a new name or a new time. The track itself is the same. */
  private write(): void {
    this.laid = { ...this.laid, text: this.draft.lay(this.data).text };
    this.keep();
  }

  /** Saves as you go. Saving the same thing again would only shuffle the list. */
  private keep(): void {
    const { draft: { id, name }, laid: { text, track } } = this;
    if (this.touched && track && this.shelf.get(id)?.text !== text) this.shelf.put({ id, name, text });
  }

  private startDrop(): void {
    const { track, problem } = this.laid;
    if (!track || problem) return;
    this.letGo();
    const { draft } = this;
    let run = { track, from: draft.selected, first: 0, until: Infinity };
    try {
      if (draft.kind === 'free') run = draft.trial(this.data);
    } catch (e) {
      if (!(e instanceof TrackError)) throw e;
      this.refused = e.message;
      return;
    }
    this.tester.stop();
    const marble = this.data.marbles[0]!;
    const { from } = run;
    const arms = track.spinners.filter((x) => x.piece < run.first).length;
    const race = new Race(this.R, this.data, run.track, { seed: 1, racers: [{ name: marble.name, marble: marble.id }], record: true, from });
    this.drop = { race, seconds: 0, over: 0, back: this.camera.distance, arms, until: run.until };
    this.marks.clear();
    this.stage.hideMarble(0, false);
    this.stage.setPlayers([0]);
  }

  private playDrop(dt: number): void {
    const d = this.drop!;
    d.seconds += dt;
    const ended = (): boolean => d.race.done || d.race.progressOf(0) >= d.until;
    while (!ended() && d.race.time < d.seconds) d.race.step();
    this.stage.show(d.race, Math.min(d.seconds, d.race.time), d.arms);
    this.stage.setGate(Math.min(1, d.seconds / GATE_SECONDS));
    this.camera.goTo(this.stage.marbles[0]!.position, Math.min(d.back, FOLLOW_FROM));
    if (ended()) d.over += dt;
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
    this.showEnds();
    this.camera.goTo(this.stage.middleOf(this.draft.selected), back);
    if (this.tester.report.seconds === null && !this.tester.report.problem) this.settle = SETTLE;
  }

  private hideMarbles(): void {
    this.data.marbles.forEach((_, i) => this.stage.hideMarble(i, true));
  }

  private tell(): void {
    const { draft, laid, tester: { report } } = this;
    const { piece } = draft;
    this.panel.update({
      name: draft.name, piece: nameOf(piece), at: draft.selected + 1, count: draft.all.length,
      canTurn: draft.canTurn, canRemove: draft.canRemove, sizeWord: draft.sizeWord,
      canUndo: draft.canUndo, canRedo: draft.canRedo, full: draft.full,
      problem: this.refused ?? (laid.problem ?? report.problem)?.say ?? null, blocked: laid.problem !== null || laid.course === null, checking: this.checking,
      seconds: report.seconds, tier: report.tier, testing: this.drop !== null, keeps: this.shelf.keeps,
      free: draft.kind === 'snap' ? null : {
        todo: laid.todo, canBend: draft.canBend, canCut: draft.canCut, canJoin: draft.canBridge,
        holding: this.hand?.kit ? KIT.flatMap((g) => g.kit).find((k) => k.id === this.hand!.kit)!.name : null,
      },
    });
  }
}
