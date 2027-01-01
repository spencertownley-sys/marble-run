import type { WindowFrame } from '../app/contract.ts';
import { button, el, setHidden, setText } from './dom.ts';

/** A border and a name over each small camera window. Press one to swap it with the main view. */
export class WindowFrames {
  readonly node = el('div', 'windows');
  private readonly frames: HTMLButtonElement[] = [];
  private readonly swap: (index: number) => void;
  private shown: WindowFrame[] = [];

  constructor(swap: (index: number) => void) {
    this.swap = swap;
  }

  update(windows: WindowFrame[]): void {
    while (this.frames.length < windows.length) this.add();
    this.frames.forEach((b, i) => {
      const w = windows[i];
      setHidden(b, !w);
      if (!w) return;
      const old = this.shown[i];
      if (!old || old.x !== w.x || old.y !== w.y || old.width !== w.width || old.height !== w.height) {
        Object.assign(b.style, { left: `${w.x}px`, top: `${w.y}px`, width: `${w.width}px`, height: `${w.height}px` });
      }
      if (old?.name !== w.name) b.setAttribute('aria-label', `${w.name} camera. Press to swap it with the main view.`);
      setText(b.firstElementChild!, w.name);
    });
    // Copies, in case the cameras move their own frames in place.
    this.shown = windows.map((w) => ({ ...w }));
  }

  private add(): void {
    const at = this.frames.length;
    const b = button('window', '', () => {
      const w = this.shown[at];
      if (w) this.swap(w.index);
    });
    b.append(el('span', 'panel cast'));
    this.frames.push(b);
    this.node.append(b);
  }
}
