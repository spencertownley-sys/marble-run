/** The card after a race. */
import type { FinalCard } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { el } from './dom.ts';
import { isDeadHeat, ordinal } from './format.ts';

/** The headline and the line under it. */
export function headline(card: FinalCard, marbles: MarbleDef[]): { title: string; line: string } {
  const [first, second] = card.results;
  const name = (racer: number): string => marbles[racer]?.name ?? '';
  const placeOf = (racer: number) => card.results.find((r) => r.racer === racer);
  const two = card.players.length > 1;
  if (!first || first.seconds === null) return { title: 'Nobody finished', line: 'Every marble got stuck. That is the track’s fault, not yours.' };
  const dead = card.margin !== null && second !== undefined && isDeadHeat(card.margin);
  const winner = card.players.findIndex((p) => p.marble === first.racer);
  const title = dead ? 'Dead heat' : winner < 0 ? `${name(first.racer)} wins` : two ? `Player ${winner + 1} wins` : 'You win';
  const said = card.players.flatMap((p, i) => {
    const r = placeOf(p.marble);
    if (!r || (i === winner && !dead)) return [];
    return [`${two ? `Player ${i + 1}` : 'You'} ${r.seconds === null ? 'didn’t finish' : `came ${ordinal(r.place)}`}.`];
  });
  if (dead) said.unshift(`${name(first.racer)} and ${name(second.racer)} crossed together.`);
  else if (card.margin !== null) said.unshift(`By ${card.margin.toFixed(3)} seconds.`);
  return { title, line: said.join(' ') || 'First across the line.' };
}

/** Times for everyone. */
export function resultsBody(card: FinalCard, marbles: MarbleDef[]): HTMLElement[] {
  const two = card.players.length > 1;
  const table = el('table', 'cast');
  for (const r of card.results) {
    const who = card.players.findIndex((p) => p.marble === r.racer);
    const tr = el('tr', who < 0 ? '' : 'mine');
    const name = el('td', '', marbles[r.racer]?.name ?? '');
    if (two && who >= 0) {
      const tag = el('span', 'tag', `P${who + 1}`);
      tag.dataset.player = String(who + 1);
      name.append(tag);
    }
    tr.append(el('td', '', String(r.place)), name, el('td', '', r.seconds === null ? 'Out' : r.seconds.toFixed(3)));
    table.append(tr);
  }
  return [table];
}
