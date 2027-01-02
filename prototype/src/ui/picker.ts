/** Pick a track, then a marble. */
import type { LevelCard, Player } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { button, el } from './dom.ts';
import { mapOf } from './map.ts';
import { setupForm } from './setup.ts';

export interface PickerOptions {
  marbles: MarbleDef[];
  levels: LevelCard[];
  current: string;
  /** Edited in place. */
  players: Player[];
  level(id: string): void;
  drop(): void;
  build(): void;
  design(id: string | null, player: number): void;
}

export const lengthText = (l: LevelCard): string => (l.seconds === null ? l.tier : `${l.tier} · ~${Math.round(l.seconds)} s`);

export function dotsRow(name: string, dots: number): HTMLElement[] {
  const row = el('span', 'dots');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `${dots} out of 5`);
  for (let i = 1; i <= 5; i++) row.append(el('i', i <= dots ? 'on' : ''));
  return [el('span', '', name), row];
}

/** Returns the Drop button. */
export function picker(host: HTMLElement, o: PickerOptions): HTMLButtonElement {
  let current = o.levels.find((l) => l.id === o.current) ?? o.levels[0]!;
  const track = el('fieldset', 'pick tracks');
  track.append(el('legend', 'cast', '1. Track'));
  const grid = el('div', 'levels');
  const about = el('div', 'about');
  const setup = el('div', 'pick-marble');
  const go = setupForm(setup, { marbles: o.marbles, players: o.players, drop: o.drop, design: o.design });

  const tiles = o.levels.map((l) => {
    const b = button('level', '', () => {
      current = l;
      o.level(l.id);
      refresh();
    });
    b.append(mapOf(l.outline), el('strong', 'cast', l.name), el('small', '', l.own ? `Yours · ${lengthText(l)}` : lengthText(l)));
    grid.append(b);
    return b;
  });
  const own = button('level new', '', o.build);
  own.append(el('b', 'cast', '+'), el('strong', 'cast', 'Build your own'), el('small', '', 'Snap a track together'));
  grid.append(own);
  track.append(grid, about);

  const refresh = (): void => {
    tiles.forEach((b, i) => b.setAttribute('aria-pressed', String(o.levels[i] === current)));
    const bars = el('div', 'bars');
    for (const t of current.traits) bars.append(...dotsRow(t.name, t.dots));
    about.replaceChildren(
      el('strong', 'cast', current.name),
      el('span', current.problem ? 'bad' : 'quiet', current.problem ? `${current.unfinished ? '' : 'Needs fixing first. '}${current.problem}` : current.about || 'Your own track.'), bars,
    );
    setup.querySelector<HTMLButtonElement>('.go')!.disabled = current.problem !== null;
  };
  host.replaceChildren(track, setup);
  host.className = 'picker';
  refresh();
  // Adding a player draws the marble side again, with a new Drop button.
  new MutationObserver(refresh).observe(setup, { childList: true });
  return go;
}
