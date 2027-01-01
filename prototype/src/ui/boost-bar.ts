import type { ButtonView, HudState, Player } from '../app/contract.ts';
import type { BoostDef, MarbleDef } from '../sim/data.ts';
import { el, setHidden, setText } from './dom.ts';
import { KEYS } from './format.ts';

const WORDS = { wait: 'Not yet', ready: 'Good now', on: 'On now', worked: 'Worked', wasted: 'Wasted' } as const;
type State = keyof typeof WORDS;

const stateOf = (v: ButtonView): State => (v.active ? 'on' : v.wasted ? 'wasted' : v.used ? 'worked' : v.ready ? 'ready' : 'wait');

/**
 * Each player's two boosts, bottom left. Hollow: poor conditions. Filled: good. Crossed out: used.
 * The words say the same for anyone who can't see the color.
 */
export class BoostBar {
  readonly node = el('div', 'boosts');
  private readonly groups: Group[];
  private readonly marbles: MarbleDef[];

  constructor(marbles: MarbleDef[], boosts: BoostDef[], press: (player: number, slot: number) => void) {
    this.marbles = marbles;
    this.groups = KEYS.map((keys, player) => new Group(player, keys, boosts, (slot) => press(player, slot)));
    this.node.append(...this.groups.map((g) => g.node));
  }

  update(state: HudState, players: Player[]): void {
    const on = state.phase === 'countdown' || state.phase === 'racing' || state.phase === 'photo';
    this.groups.forEach((g, i) => {
      const views = on ? state.boosts[i] : null;
      setHidden(g.node, !views);
      if (!views) return;
      const marble = this.marbles[players[i]?.marble ?? -1]?.name ?? '';
      g.update(views, state.seconds, state.boosts.length > 1, marble);
    });
  }
}

class Group {
  readonly node: HTMLDivElement;
  private readonly player: number;
  private readonly boosts: BoostDef[];
  private readonly label = el('div', 'who cast');
  private readonly buttons: HTMLButtonElement[];
  /** Race clock when each boost started, for the draining bar. */
  private readonly began: (number | null)[] = [null, null];

  constructor(player: number, keys: readonly string[], boosts: BoostDef[], press: (slot: number) => void) {
    this.player = player;
    this.boosts = boosts;
    this.node = el('div', 'boost-group');
    this.node.dataset.player = String(player + 1);
    this.node.setAttribute('role', 'group');
    this.buttons = keys.map((key, slot) => {
      const b = el('button', 'boost cast');
      b.type = 'button';
      // Pressing on the way down, not the way up: timing is the whole game.
      b.onpointerdown = (e) => { if (e.button === 0) press(slot); };
      // A click with no pointer behind it comes from Enter, Space or a screen reader.
      b.onclick = (e) => { if (e.detail === 0) press(slot); };
      b.append(el('kbd', '', key), el('span', 'what'), el('small', ''), el('i', 'drain'));
      return b;
    });
    const row = el('div', 'pair');
    row.append(...this.buttons);
    this.node.append(this.label, row);
  }

  update(views: ButtonView[], seconds: number, named: boolean, marble: string): void {
    setHidden(this.label, !named);
    setText(this.label, `P${this.player + 1} ${marble}`);
    const label = `Player ${this.player + 1} boosts`;
    if (this.node.getAttribute('aria-label') !== label) this.node.setAttribute('aria-label', label);
    this.buttons.forEach((b, k) => {
      const v = views[k];
      setHidden(b, !v);
      if (v) this.show(b, k, v, seconds);
    });
  }

  private show(b: HTMLButtonElement, k: number, v: ButtonView, seconds: number): void {
    const def = this.boosts.find((d) => d.id === v.id);
    const state = stateOf(v);
    if (b.dataset.state !== state || b.dataset.id !== v.id) {
      b.dataset.state = state;
      b.dataset.id = v.id;
      b.setAttribute('aria-pressed', String(v.used));
      b.setAttribute('aria-disabled', String(v.used));
      setText(b.children[1]!, def?.name ?? v.id);
      setText(b.children[2]!, WORDS[state]);
      this.began[k] = state === 'on' ? seconds : null;
    }
    const began = this.began[k];
    if (began === null || began === undefined) return;
    // Runs on the race clock, so it drains slowly in slow motion too.
    const left = Math.max(0, 1 - (seconds - began) / (def?.seconds ?? 1));
    (b.children[3] as HTMLElement).style.transform = `scaleX(${left.toFixed(3)})`;
  }
}
