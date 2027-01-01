import type { HudState, Player } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import type { Result } from '../sim/race.ts';
import { el, setHidden, setText } from './dom.ts';

/** Gaps change four times a second. Any faster and nobody can read them. */
const GAP_RATE = 4;

/** Who is where, top left. Rows slide when places change. */
export class Standings {
  readonly node = el('ol', 'standings cast');
  private readonly rows: HTMLLIElement[];
  private tick = -1;
  private order = '';

  constructor(marbles: MarbleDef[]) {
    this.node.setAttribute('aria-label', 'Standings');
    this.rows = marbles.map((m) => {
      const li = el('li', 'panel');
      const chip = el('span', 'chip');
      chip.style.background = m.look.base;
      li.append(el('span', 'place'), chip, el('span', 'name', m.name.toUpperCase()), el('span', 'tag'), el('span', 'time'));
      this.node.append(li);
      return li;
    });
  }

  update(state: HudState, players: Player[]): void {
    // Hidden in a photo finish, because the order would give away the winner. The results card has its own table.
    const on = state.phase === 'countdown' || state.phase === 'racing';
    setHidden(this.node, !on);
    if (!on) return;
    const tick = Math.floor(state.seconds * GAP_RATE);
    const order = state.results.map((r) => r.racer).join();
    const fresh = tick !== this.tick || order !== this.order;
    this.tick = tick;
    this.order = order;
    state.results.forEach((r, i) => {
      const li = this.rows[r.racer]!;
      const at = `translateY(calc(${i} * var(--row)))`;
      if (li.style.transform !== at) li.style.transform = at;
      const who = players.findIndex((p) => p.marble === r.racer);
      const player = who < 0 ? '' : String(who + 1);
      if (li.dataset.player !== player) li.dataset.player = player;
      const [place, , , tag, time] = li.children;
      setText(place!, String(i + 1));
      setText(tag!, who >= 0 && players.length > 1 ? `P${who + 1}` : '');
      if (fresh || r.status !== 'racing') setText(time!, timeText(r, i, state));
    });
  }
}

function timeText(r: Result, i: number, state: HudState): string {
  if (r.status === 'out') return 'OUT';
  if (r.seconds !== null) return r.seconds.toFixed(3);
  if (i === 0 || state.phase !== 'racing') return '';
  return `+${(state.gaps[r.racer] ?? 0).toFixed(1)}`;
}
