import type { BoostDef, MarbleDef } from '../sim/data.ts';
import type { BoostView, Result } from '../sim/race.ts';
import { el } from './dom.ts';
import { setupForm, type Choice } from './setup.ts';

export const clockText = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Standings, clock, boost buttons, and the cards before and after a race. */
export class Hud {
  onDrop: () => void = () => {};
  onCamera: () => void = () => {};
  /** The player changed marble or boosts on the setup card. */
  onPick: () => void = () => {};
  onBoost: (slot: number) => void = () => {};
  private readonly rows: HTMLLIElement[];
  private readonly list = el('ol', 'standings cast');
  private readonly clock = el('div', 'clock panel cast');
  private readonly hint = el('button', 'hint panel');
  private readonly card = el('section', 'card panel');
  private readonly marbles: MarbleDef[];
  private readonly boosts: BoostDef[];
  private readonly buttons: HTMLButtonElement[];
  private readonly bar = el('div', 'boosts');

  constructor(host: HTMLElement, marbles: MarbleDef[], boosts: BoostDef[]) {
    this.marbles = marbles;
    this.boosts = boosts;
    this.buttons = [0, 1].map((slot) => {
      const b = el('button', 'boost cast');
      // Pressing on the way down, not the way up: timing is the whole game.
      b.onpointerdown = () => this.onBoost(slot);
      b.tabIndex = -1;
      b.append(el('kbd', '', String(slot + 1)), el('span', 'what'), el('small', ''));
      this.bar.append(b);
      return b;
    });
    this.bar.hidden = true;
    const hud = el('div', 'hud');
    this.rows = marbles.map((m) => {
      const li = el('li', 'panel');
      const chip = el('span', 'chip');
      chip.style.background = m.look.base;
      li.append(el('span', 'place'), chip, el('span', 'name', m.name.toUpperCase()), el('span', 'time'));
      this.list.append(li);
      return li;
    });
    this.hint.style.cssText = 'font: 400 var(--text) Barlow, sans-serif; background: rgb(22 32 43 / 0.9)';
    this.hint.onclick = () => this.onCamera();
    hud.append(this.list, this.clock, this.bar, this.hint, this.card);
    host.append(hud);
  }

  update(results: Result[], seconds: number, phase: 'ready' | 'racing' | 'over'): void {
    this.list.hidden = this.hint.hidden = phase === 'ready';
    results.forEach((r, i) => {
      const li = this.rows[r.racer]!;
      const top = `translateY(${i * 4.3}vh)`;
      if (li.style.transform !== top) li.style.transform = top;
      const [place, , , time] = li.children;
      place!.textContent = String(i + 1);
      time!.textContent = r.status === 'out' ? 'OUT' : r.seconds === null ? '' : r.seconds.toFixed(2);
    });
    this.clock.innerHTML = '';
    if (phase === 'racing') this.clock.append(el('small', '', 'LIVE'));
    this.clock.append(clockText(seconds));
  }

  camera(name: string): void {
    this.hint.innerHTML = '';
    this.hint.append(el('b', '', 'C'), ` ${name}`);
  }

  /** Marks which row is the player's. */
  setMine(racer: number): void {
    this.rows.forEach((li, i) => li.classList.toggle('mine', i === racer));
  }

  /** Hollow: poor conditions. Filled: good. Crossed out: used. The words say the same for anyone who can't see the color. */
  showBoosts(views: BoostView[], racing: boolean): void {
    this.bar.hidden = !racing;
    views.forEach((v, k) => {
      const b = this.buttons[k]!;
      const state = v.active ? 'on' : v.used ? 'used' : v.ready ? 'ready' : 'wait';
      if (b.dataset.state === state && b.dataset.id === v.id) return;
      b.dataset.state = state;
      b.dataset.id = v.id;
      b.children[1]!.textContent = this.nameOf(v.id);
      b.children[2]!.textContent = { on: 'Working', used: 'Used', ready: 'Good now', wait: 'Hold' }[state];
    });
  }

  nameOf(boost: string): string {
    return this.boosts.find((b) => b.id === boost)?.name ?? boost;
  }

  showSetup(track: string, choice: Choice): void {
    let go: HTMLButtonElement | null = null;
    const check = (): void => {
      this.onPick();
      if (!go) return;
      go.disabled = choice.boosts.length !== 2;
      go.textContent = go.disabled ? 'Pick 2 boosts' : 'Drop';
    };
    const form = setupForm(this.marbles, this.boosts, choice, check);
    go = this.fill(track, 'You can’t steer. You get two boosts, once each. A button fills yellow when conditions are good.', 'Drop', () => this.onDrop(), form);
    check();
  }

  showResults(results: Result[], mine: number, notes: string[], onChange: () => void): void {
    const place = results.find((r) => r.racer === mine)!.place;
    const winner = this.marbles[results[0]!.racer]!.name;
    const table = el('table', 'cast');
    for (const r of results) {
      const tr = el('tr', r.racer === mine ? 'mine' : '');
      tr.append(
        el('td', '', String(r.place)),
        el('td', '', this.marbles[r.racer]!.name),
        el('td', '', r.seconds === null ? 'Out' : r.seconds.toFixed(3)),
      );
      table.append(tr);
    }
    const title = place === 1 ? 'You win' : `${winner} wins`;
    const list = el('ul', 'notes');
    for (const n of notes) list.append(el('li', '', n));
    const change = el('button', 'plain', 'Change marble or boosts');
    change.onclick = onChange;
    const go = this.fill(title, place === 1 ? 'First across the line.' : `You came ${ordinal(place)}.`, 'Race again', () => this.onDrop(), table, list);
    go.after(change);
    this.card.classList.add('results');
  }

  hideCard(): void {
    this.card.hidden = true;
  }

  private fill(title: string, line: string, action: string, act: () => void, ...extra: HTMLElement[]): HTMLButtonElement {
    const go = el('button', 'go', action);
    go.onclick = act;
    this.card.replaceChildren(el('h1', 'cast', title), el('p', '', line), ...extra, go);
    this.card.classList.remove('results');
    this.card.hidden = false;
    go.focus({ preventScroll: true });
    return go;
  }
}

export const ordinal = (n: number): string => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
