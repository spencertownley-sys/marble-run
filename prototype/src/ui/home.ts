/** The plain menu cards: home, pause, and the player's own tracks. */
import type { HudActions, LevelCard } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { ballOf } from './ball.ts';
import { strengthText } from './designer.ts';
import { button, el } from './dom.ts';
import { mapOf } from './map.ts';
import { lengthText } from './picker.ts';

/** Milliseconds "Really delete?" stays up, and how soon after the first press a second one doesn't count. */
const ASK_FOR = 5000;
const DOUBLE_CLICK = 500;

/** A column of big buttons. The first one is the main one. */
function column(...buttons: HTMLElement[]): HTMLElement {
  const nav = el('div', 'menu');
  nav.append(...buttons);
  return nav;
}

export const homeMenu = (a: HudActions): HTMLElement => column(
  button('go', 'Race', () => a.pick()),
  button('ghost', 'Build a track', () => a.tracks()),
  button('ghost', 'Design a marble', () => a.marbles()),
);

export const pauseMenu = (a: HudActions, own: boolean): HTMLElement => column(
  button('go', 'Resume', () => a.resume()),
  button('ghost', 'Restart race', () => a.restart()),
  button('ghost', 'Change marble or track', () => a.pick()),
  ...(own ? [button('ghost', 'Edit this track', () => a.editCurrent())] : []),
  button('ghost', 'Main menu', () => a.home()),
);

export const keyHelp = (): HTMLElement => {
  const p = el('p', 'keys');
  for (const [key, what] of [['C', 'next camera'], ['V', 'hide the small windows'], ['Esc', 'pause']] as const) p.append(el('b', '', key), ` ${what}  `);
  return p;
};

/** Asks once before it deletes. */
function deleteButton(act: () => void): HTMLButtonElement {
  let asked = 0;
  const gone = button('plain', 'Delete', () => {
    const waited = performance.now() - asked;
    // A double-click is not a yes, and neither is a press long after the question.
    if (gone.textContent === 'Delete' || waited > ASK_FOR) {
      asked = performance.now();
      gone.textContent = 'Really delete?';
      setTimeout(() => { if (performance.now() - asked >= ASK_FOR) gone.textContent = 'Delete'; }, ASK_FOR + 50);
    } else if (waited > DOUBLE_CLICK) act();
  });
  gone.onblur = () => { gone.textContent = 'Delete'; };
  return gone;
}

/** The marbles the player made. */
export function marblesList(own: MarbleDef[], a: HudActions): HTMLElement[] {
  const list = el('div', 'own');
  for (const m of own) {
    const row = el('div', 'row');
    const words = el('div', 'words');
    words.append(el('strong', 'cast', m.name), el('small', '', strengthText(m.stats)));
    row.append(ballOf(m.look), words, button('small', 'Change', () => a.design(m.id)), deleteButton(() => a.removeMarble(m.id)));
    list.append(row);
  }
  const foot = el('div', 'foot');
  foot.append(button('go', 'New marble', () => a.design(null)), button('plain', 'Main menu', () => a.home()));
  return [...(own.length ? [list] : []), foot];
}

/** Opens a file from this computer. */
function openButton(a: HudActions): HTMLElement[] {
  const file = el('input', '');
  file.type = 'file';
  file.accept = '.mrtrack,.json,application/json';
  file.hidden = true;
  file.onchange = () => {
    if (file.files?.[0]) a.openFile(file.files[0]);
    file.value = '';
  };
  return [button('plain', 'Open a track file', () => file.click()), file];
}

/** The player's tracks, and three ways to start another. */
export function tracksList(own: LevelCard[], levels: LevelCard[], a: HudActions): HTMLElement[] {
  const list = el('div', 'own');
  for (const t of own) {
    const row = el('div', 'row');
    const words = el('div', 'words');
    words.append(el('strong', 'cast', t.name), el('small', '', t.broken ? 'Save the file to keep it' : t.problem ? t.unfinished ? 'Not joined up yet' : 'Needs fixing' : lengthText(t)));
    row.append(mapOf(t.outline), words, ...(t.broken ? [] : [button('small', 'Edit', () => a.build(t.id))]), button('plain', 'Save file', () => a.saveFile(t.id)), deleteButton(() => a.remove(t.id)));
    list.append(row);
  }
  const foot = el('div', 'foot');
  foot.append(button('go', 'New track', () => a.build(null)), ...openButton(a), button('plain', 'Main menu', () => a.home()));
  const copies = el('div', 'copies');
  copies.append(el('span', 'quiet', 'Or start from a copy of'));
  for (const l of levels) copies.append(button('plain', l.name, () => a.copy(l.id)));
  return [...(own.length ? [list] : []), foot, copies];
}

/** Two ways to build. */
export const buildChoice = (a: HudActions): HTMLElement => {
  const both = el('div', 'ways');
  const way = (kind: 'snap' | 'free', title: string, ...lines: string[]): HTMLElement => {
    const b = button('way', '', () => a.buildNew(kind));
    b.append(el('strong', 'cast', title), ...lines.map((l) => el('span', '', l)));
    return b;
  };
  both.append(
    way('snap', 'Snap together', 'Click a piece and it joins the end. The finish line follows.', 'Quickest way to a working track.'),
    way('free', 'Free build', 'Put pieces anywhere, at any height. Drag, spin and raise them.', 'Join them up when you’re ready.'),
  );
  const foot = el('div', 'foot');
  foot.append(...openButton(a), button('plain', 'Main menu', () => a.home()));
  const all = el('div', '');
  all.append(both, foot);
  return all;
};
