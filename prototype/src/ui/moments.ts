/** The two full-screen moments: the countdown and the photo finish. */
import { button, el, setHidden, setText } from './dom.ts';
import { isDeadHeat } from './format.ts';

export class Countdown {
  readonly node = el('div', 'countdown cast');

  constructor() {
    this.node.setAttribute('role', 'status');
    this.node.hidden = true;
  }

  update(left: number | null): void {
    setHidden(this.node, left === null);
    const text = left === null ? '' : String(left);
    if (this.node.textContent === text) return;
    // A new element each second, so the little pop plays again.
    this.node.replaceChildren(el('span', '', text));
  }
}

const SKIP_AFTER_MS = 1100;

export class PhotoFinish {
  readonly node = el('section', 'photo');
  private readonly names = el('div', 'names cast');
  private readonly gap = el('div', 'gap cast');
  private readonly line = el('p', '');
  private readonly skip: HTMLButtonElement;
  private timer = 0;

  constructor(skip: () => void) {
    this.skip = button('plain', 'Skip', skip);
    const words = el('div', 'panel');
    this.gap.setAttribute('role', 'status');
    words.append(el('h1', 'cast', 'Photo finish'), this.names, this.gap, this.line, this.skip);
    this.node.append(words);
    this.node.hidden = true;
  }

  /** `names` is first then second, but they show in A to Z order until the gap does, so nobody can guess the winner. */
  show(photo: { names: [string, string]; margin: number | null } | null): void {
    if (!photo) {
      window.clearTimeout(this.timer);
      setHidden(this.node, true);
      return;
    }
    if (this.node.hidden) {
      this.node.hidden = false;
      this.skip.style.visibility = 'hidden';
      this.timer = window.setTimeout(() => {
        this.skip.style.visibility = '';
        this.skip.focus({ preventScroll: true });
      }, SKIP_AFTER_MS);
    }
    const { names, margin } = photo;
    setText(this.names, [...names].sort().join(' and '));
    this.node.classList.toggle('measured', margin !== null);
    if (margin === null) {
      setText(this.gap, '');
      setText(this.line, 'Who got there first?');
    } else if (isDeadHeat(margin)) {
      setText(this.gap, 'Dead heat');
      setText(this.line, 'Too close for the clock to split them.');
    } else {
      setText(this.gap, margin.toFixed(3));
      setText(this.line, `${names[0]} wins by ${margin.toFixed(3)} seconds.`);
    }
  }
}
