/** The card before a race: pick a marble, pick two boosts, drop. */
import type { BoostDef, MarbleDef } from '../sim/data.ts';
import { el } from './dom.ts';

export interface Choice {
  /** Index into the marble list. */
  marble: number;
  /** Boost ids, in button order. */
  boosts: string[];
}

/** What to tell a player about each boost: what it does, when to press, how it goes wrong. */
const HELP: Record<string, string> = {
  tailwind: 'Blows you along when you’re slow on open road. Best just out of a curve. No help in one.',
  grip: 'Keeps your speed through a curve. Press as you reach a hard one. Nothing on a straight.',
  bounce_save: 'Saves your next hard landing. Press just before a drop. Runs out if you don’t land.',
};
const STATS = [['heft', 'Heft'], ['roll', 'Roll'], ['grip', 'Grip'], ['bounce', 'Bounce']] as const;

export function setupForm(marbles: MarbleDef[], boosts: BoostDef[], choice: Choice, changed: () => void): HTMLElement {
  const form = el('div', 'setup');

  const left = el('fieldset', 'pick');
  left.append(el('legend', 'cast', 'Your marble'));
  const row = el('div', 'marbles');
  const about = el('div', 'about');
  const show = (): void => {
    const m = marbles[choice.marble]!;
    const bars = el('div', 'bars');
    for (const [key, label] of STATS) {
      const bar = el('span', 'bar');
      bar.style.setProperty('--n', String(m.stats[key]));
      bars.append(el('span', '', label), bar);
    }
    about.replaceChildren(el('strong', 'cast', m.name), el('span', 'quiet', `Good at: ${m.goodAt.toLowerCase()}`), bars);
    row.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === choice.marble)));
    changed();
  };
  marbles.forEach((m, i) => {
    const b = el('button', 'ball');
    b.type = 'button';
    b.title = m.name;
    b.setAttribute('aria-label', m.name);
    b.style.background = `radial-gradient(circle at 32% 28%, #fff 0 6%, transparent 22%), linear-gradient(135deg, ${m.look.base} 55%, ${m.look.swirl})`;
    b.onclick = () => { choice.marble = i; show(); };
    row.append(b);
  });
  left.append(row, about);

  const right = el('fieldset', 'pick');
  right.append(el('legend', 'cast', 'Boosts: pick 2'));
  const mark = (): void => {
    right.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(choice.boosts.includes(b.value))));
    changed();
  };
  for (const def of boosts) {
    const b = el('button', 'boost-pick');
    b.type = 'button';
    b.value = def.id;
    b.append(el('strong', 'cast', def.name), el('span', '', HELP[def.id] ?? def.does));
    b.onclick = () => {
      // Picking a third swaps out the older pick, so there is never an error to read.
      if (choice.boosts.includes(def.id)) choice.boosts = choice.boosts.filter((id) => id !== def.id);
      else choice.boosts = [...choice.boosts, def.id].slice(-2);
      mark();
    };
    right.append(b);
  }
  form.append(left, right);
  show();
  mark();
  return form;
}
