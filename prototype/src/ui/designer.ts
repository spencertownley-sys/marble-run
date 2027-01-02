/** Design a marble: split the points, paint it, name it. */
import type { HudActions } from '../app/contract.ts';
import { canGive, give, leftOver, LONGEST_NAME, MOST, PATTERNS, POINTS, STATS, strongest } from '../app/marbles.ts';
import type { MarbleDef, StatName, Stats } from '../sim/data.ts';
import { ballOf } from './ball.ts';
import { button, el, setText } from './dom.ts';

/** What each stat does, from the Game Design doc. */
export const STAT_WORDS: Record<StatName, [name: string, does: string]> = {
  heft: ['Heft', 'Holds its line when marbles collide'],
  roll: ['Roll', 'Keeps its speed on long flat runs'],
  grip: ['Grip', 'Loses less speed in tight curves'],
  bounce: ['Bounce', 'Springs off pegs and walls'],
};

/** One line about a marble the player made. */
export function strengthText(s: Stats): string {
  const best = strongest(s).map((k) => STAT_WORDS[k][0].toLowerCase());
  return best.length === 0 ? 'Yours. A bit of everything.' : `Yours. Mostly ${best.length > 2 ? `${best.slice(0, -1).join(', ')} and ${best.at(-1)}` : best.join(' and ')}.`;
}

const PAINTS = ['#f4f1ea', '#f2b632', '#f08a24', '#d23b2f', '#e0529c', '#7a4fd0', '#1e5aa8', '#59b7e8', '#16a394', '#3aa655', '#8a5a33', '#20262e'];

export function designer(host: HTMLElement, from: MarbleDef, fresh: boolean, a: HudActions): void {
  const m: MarbleDef = { ...from, stats: { ...from.stats }, look: { ...from.look } };
  const art = el('div', 'art');
  const spare = el('p', 'spare');
  spare.setAttribute('role', 'status');
  const save = button('go', fresh ? 'Save and race it' : 'Save', () => {
    m.name = name.value.trim() || 'Mine';
    a.saveMarble(m);
  });

  const name = el('input', 'name');
  name.maxLength = LONGEST_NAME;
  name.value = m.name;
  name.placeholder = 'Name it';
  name.setAttribute('aria-label', 'Marble name');
  name.onkeydown = (e) => {
    if (e.key === 'Enter') name.blur();
    // Keys typed in a box stay in the box, so Esc has to be caught here.
    if (e.key === 'Escape' && !e.isComposing) a.leaveDesign();
  };

  const rows = STATS.map((stat) => {
    const [label, does] = STAT_WORDS[stat];
    const row = el('div', 'stat');
    const words = el('div', 'words');
    words.append(el('strong', 'cast', label), el('small', '', does));
    const bar = el('span', 'bar');
    bar.setAttribute('role', 'img');
    const change = (way: 1 | -1) => (): void => {
      give(m.stats, stat, way);
      refresh();
    };
    const less = button('small', '−', change(-1));
    const more = button('small', '+', change(1));
    less.setAttribute('aria-label', `Less ${label}`);
    more.setAttribute('aria-label', `More ${label}`);
    row.append(words, less, bar, more);
    return { row, stat, bar, less, more };
  });

  const paints = (title: string, key: 'base' | 'swirl'): { node: HTMLElement; refresh(): void } => {
    const node = el('div', 'paints');
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', title);
    const any = el('input', 'paint');
    any.type = 'color';
    any.title = 'Any color';
    any.setAttribute('aria-label', `${title}: any color`);
    any.oninput = () => { m.look[key] = any.value; refresh(); };
    const chips = PAINTS.map((color) => {
      const b = button('paint', '', () => { m.look[key] = color; refresh(); });
      b.style.background = color;
      b.setAttribute('aria-label', color);
      return b;
    });
    node.append(el('span', 'quiet', title), ...chips, any);
    return { node, refresh: () => {
      any.value = m.look[key];
      chips.forEach((b, i) => b.setAttribute('aria-pressed', String(PAINTS[i] === m.look[key])));
    } };
  };
  const base = paints('Main color', 'base');
  const swirl = paints('Pattern color', 'swirl');
  const shapes = el('div', 'shapes');
  const patterns = PATTERNS.map((p) => {
    const b = button('shape', '', () => { m.look.pattern = p; refresh(); });
    b.setAttribute('aria-label', `Pattern: ${p}`);
    shapes.append(b);
    return b;
  });

  const refresh = (): void => {
    art.replaceChildren(ballOf(m.look));
    for (const r of rows) {
      r.bar.style.setProperty('--n', String(m.stats[r.stat]));
      r.bar.setAttribute('aria-label', `${m.stats[r.stat]} out of ${MOST}`);
      r.less.disabled = !canGive(m.stats, r.stat, -1);
      r.more.disabled = !canGive(m.stats, r.stat, 1);
    }
    const left = leftOver(m.stats);
    setText(spare, left === 0 ? `All ${POINTS} points are spent. Take one away to move it.` : `${left} ${left === 1 ? 'point' : 'points'} left to spend.`);
    spare.classList.toggle('due', left > 0);
    save.disabled = left > 0;
    base.refresh();
    swirl.refresh();
    patterns.forEach((b, i) => {
      const pattern = PATTERNS[i]!;
      b.replaceChildren(ballOf({ ...m.look, pattern }));
      b.setAttribute('aria-pressed', String(pattern === m.look.pattern));
    });
  };

  const left = el('div', 'paint-side');
  left.append(art, name, shapes, base.node, swirl.node);
  const right = el('div', 'stat-side');
  right.append(...rows.map((r) => r.row), spare);
  const both = el('div', 'designer');
  both.append(left, right);
  const foot = el('div', 'foot');
  foot.append(save, button('plain', 'Cancel', () => a.leaveDesign()));
  host.replaceChildren(both, foot);
  refresh();
}
