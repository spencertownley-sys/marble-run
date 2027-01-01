import type { MarbleDef } from '../sim/data.ts';
import type { Result } from '../sim/race.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};

export const clockText = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Standings, clock and the start and results cards. */
export class Hud {
  onDrop: () => void = () => {};
  onCamera: () => void = () => {};
  private readonly rows: HTMLLIElement[];
  private readonly clock = el('div', 'clock panel cast');
  private readonly hint = el('button', 'hint panel');
  private readonly card = el('section', 'card panel');
  private readonly marbles: MarbleDef[];

  constructor(host: HTMLElement, marbles: MarbleDef[]) {
    this.marbles = marbles;
    const hud = el('div', 'hud');
    const list = el('ol', 'standings cast');
    this.rows = marbles.map((m) => {
      const li = el('li', 'panel');
      const chip = el('span', 'chip');
      chip.style.background = m.look.base;
      li.append(el('span', 'place'), chip, el('span', 'name', m.name.toUpperCase()), el('span', 'time'));
      list.append(li);
      return li;
    });
    this.hint.style.cssText = 'font: 400 var(--text) Barlow, sans-serif; background: rgb(22 32 43 / 0.9)';
    this.hint.onclick = () => this.onCamera();
    hud.append(list, this.clock, this.hint, this.card);
    host.append(hud);
  }

  update(results: Result[], seconds: number, phase: 'ready' | 'racing' | 'over'): void {
    results.forEach((r, i) => {
      const li = this.rows[r.racer]!;
      const top = `translateY(${i * 4.3}vh)`;
      if (li.style.transform !== top) li.style.transform = top;
      const [place, , , time] = li.children;
      place!.textContent = phase === 'ready' ? '–' : String(i + 1);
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

  showStart(track: string): void {
    this.fill(track, 'Eight marbles, random lanes. Same track, different race every time.', 'Drop');
  }

  showResults(results: Result[], seed: number, leadChanges: number): void {
    const winner = this.marbles[results[0]!.racer]!.name;
    const table = el('table', 'cast');
    for (const r of results) {
      const tr = el('tr', '');
      tr.append(
        el('td', '', String(r.place)),
        el('td', '', this.marbles[r.racer]!.name),
        el('td', '', r.seconds === null ? 'Out' : r.seconds.toFixed(3)),
      );
      table.append(tr);
    }
    this.fill(`${winner} wins`, `${leadChanges} lead changes. Race number ${seed}.`, 'Race again', table);
    this.card.classList.add('results');
  }

  hideCard(): void {
    this.card.hidden = true;
  }

  private fill(title: string, line: string, action: string, extra?: HTMLElement): void {
    const go = el('button', '', action);
    go.onclick = () => this.onDrop();
    this.card.replaceChildren(el('h1', 'cast', title), el('p', '', line), ...(extra ? [extra] : []), go);
    this.card.classList.remove('results');
    this.card.hidden = false;
    go.focus({ preventScroll: true });
  }
}
