/** The builder's buttons. Quiet, and at the edges: the track is the screen. */
import type { BuilderActions, BuilderState, KitView } from '../app/contract.ts';
import { button, el, setHidden, setText } from './dom.ts';
import { mapOf } from './map.ts';

export class BuilderPanel {
  readonly node = el('div', 'bench');
  private readonly name = el('input', 'name');
  private readonly status = el('div', 'status');
  private readonly statusText = el('span', '');
  private readonly piece = el('span', 'piece');
  private readonly buttons: Record<'undo' | 'redo' | 'turn' | 'bigger' | 'smaller' | 'remove' | 'test' | 'race' | 'clear' | 'free' | 'left' | 'right' | 'up' | 'down' | 'more' | 'less' | 'cut' | 'join', HTMLButtonElement>;
  /** Free building only. */
  private readonly move = el('div', 'tools');
  private readonly kit: HTMLButtonElement[] = [];
  private readonly warning = el('p', 'warning', 'This browser won’t keep tracks. Save a file before you close the page.');

  constructor(host: HTMLElement, kit: KitView[], a: BuilderActions) {
    this.node.hidden = true;
    this.name.maxLength = 40;
    this.name.setAttribute('aria-label', 'Track name');
    this.name.onchange = () => a.rename(this.name.value);
    this.name.onkeydown = (e) => { if (e.key === 'Enter') this.name.blur(); };
    const small = (text: string, hint: string, act: () => void): HTMLButtonElement => {
      const b = button('small', text, act);
      b.title = hint;
      return b;
    };
    const b = this.buttons = {
      undo: small('Undo', 'Ctrl+Z', () => a.undo()),
      redo: small('Redo', 'Ctrl+Y', () => a.redo()),
      turn: small('Turn', 'Bend it the other way. Q or E', () => a.turn()),
      bigger: small('Longer', '+', () => a.stretch(1)),
      smaller: small('Shorter', '-', () => a.stretch(-1)),
      remove: small('Remove', 'Delete, or right-click a piece', () => a.remove()),
      test: small('Drop a marble here', 'Space', () => a.test()),
      race: button('small go', 'Race it', () => a.race()),
      clear: small('Start over', 'You can undo this', () => a.clear()),
      free: small('Free build', 'Move pieces anywhere. Opens a copy, so this track stays as it is', () => a.free()),
      left: small('⟲', 'Spin left. Q', () => a.spin(1)),
      right: small('⟳', 'Spin right. E', () => a.spin(-1)),
      up: small('Higher', 'Page Up, or drag with Shift', () => a.raise(1)),
      down: small('Lower', 'Page Down, or drag with Shift', () => a.raise(-1)),
      more: small('Bend more', ']', () => a.bend(1)),
      less: small('Bend less', '[', () => a.bend(-1)),
      cut: small('Break apart', 'Let go of everything before this piece. X', () => a.cut()),
      join: small('Join the gap', 'Fill the space to the nearest loose end. J', () => a.join()),
    };
    this.status.setAttribute('role', 'status');
    this.status.append(this.statusText);

    const top = el('header', 'bar');
    const left = el('div', 'group');
    left.append(small('Done', 'Saved as you go', () => a.leave()), this.name, b.undo, b.redo, b.clear, b.free, small('Save file', 'Keep it, or send it to a friend', () => a.saveFile()));
    const right = el('div', 'group');
    right.append(this.status, b.test, b.race);
    top.append(left, right);

    const tray = el('footer', 'tray');
    const tools = el('div', 'tools');
    tools.append(
      small('◀', 'Previous piece. Left arrow', () => a.step(-1)), this.piece, small('▶', 'Next piece. Right arrow', () => a.step(1)),
      b.turn, b.less, b.more, small('Steeper', 'F', () => a.tilt(1)), small('Gentler', 'R', () => a.tilt(-1)), b.bigger, b.smaller, b.remove,
    );
    this.move.append(el('span', 'quiet', 'Drag track to move it. Shift-drag for height.'), b.left, b.right, b.up, b.down, b.cut, b.join);
    const shelf = el('div', 'shelf');
    for (const g of kit) {
      const group = el('section', '');
      group.style.setProperty('--n', String(g.kit.length));
      const row = el('div', 'kit');
      for (const k of g.kit) {
        const add = button('add-piece', '', () => a.add(k.id));
        add.style.setProperty('--piece', k.color);
        add.append(mapOf(k.outline), el('span', '', k.name));
        add.title = `Add: ${k.name}`;
        this.kit.push(add);
        row.append(add);
      }
      group.append(el('h2', 'cast', g.name), row);
      shelf.append(group);
    }
    tray.append(this.move, tools, shelf);
    this.warning.hidden = true;
    this.node.append(top, this.warning, tray);
    host.append(this.node);
  }

  show(on: boolean): void {
    setHidden(this.node, !on);
  }

  update(s: BuilderState): void {
    const { buttons: b } = this;
    if (document.activeElement !== this.name && this.name.value !== s.name) this.name.value = s.name;
    setText(this.piece, `${s.piece}, ${s.at} of ${s.count}`);
    b.undo.disabled = !s.canUndo;
    b.redo.disabled = !s.canRedo;
    b.turn.disabled = !s.canTurn;
    b.remove.disabled = !s.canRemove;
    b.bigger.disabled = b.smaller.disabled = s.sizeWord === null;
    setText(b.bigger, s.sizeWord === 'rows' ? 'More pegs' : s.sizeWord === 'size' ? 'Wider' : 'Longer');
    setText(b.smaller, s.sizeWord === 'rows' ? 'Fewer pegs' : s.sizeWord === 'size' ? 'Tighter' : 'Shorter');
    b.race.disabled = s.blocked;
    b.test.disabled = s.problem !== null && s.blocked && !s.testing;
    setText(b.test, s.testing ? 'Stop' : 'Drop a marble here');
    for (const k of this.kit) k.disabled = s.full;
    setHidden(b.free, s.free !== null);
    for (const only of [this.move, b.more, b.less]) setHidden(only, s.free === null);
    b.more.disabled = b.less.disabled = !s.free?.canBend;
    b.cut.disabled = !s.free?.canCut;
    b.join.disabled = !s.free?.canJoin;
    b.turn.title = `Bend it the other way. ${s.free ? 'T' : 'Q or E'}`;
    this.kit.forEach((k) => k.setAttribute('aria-pressed', String(s.free?.holding === k.textContent)));
    setHidden(this.warning, s.keeps);
    this.status.classList.toggle('bad', s.problem !== null);
    const hint = s.free?.holding ? `Click to put it down. Point at a green arrow to join. Press ${s.free.holding} again to add it here.` : s.free?.todo;
    setText(this.statusText, s.problem ?? hint ?? (s.checking ? 'Checking…' : s.full ? 'That’s every piece you can use.'
      : !s.canUndo && s.count <= 5 ? 'Click a piece below to add it.' : s.seconds === null ? '' : `${s.tier} · ~${Math.round(s.seconds)} s`));
  }
}
