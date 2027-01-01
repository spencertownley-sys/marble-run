/** The card before a race: each player picks a marble and two boosts, then drop. */
import type { Player } from '../app/contract.ts';
import type { BoostDef, MarbleDef } from '../sim/data.ts';
import { button, el, setText } from './dom.ts';
import { KEYS } from './format.ts';

/** What to tell a player about each boost: what it does, when to press, how it goes wrong. */
const HELP: Record<string, string> = {
  tailwind: 'Blows you along when you’re slow on open road. Best just out of a curve. No help in one.',
  grip: 'Keeps your speed through a curve. Press as you reach a hard one. Nothing on a straight.',
  bounce_save: 'Saves your next hard landing. Press just before a drop. Runs out if you don’t land.',
};
const STATS = [['heft', 'Heft'], ['roll', 'Roll'], ['grip', 'Grip'], ['bounce', 'Bounce']] as const;
const BOOSTS_EACH = 2;
const MAX_PLAYERS = KEYS.length;

export interface SetupOptions {
  marbles: MarbleDef[];
  boosts: BoostDef[];
  /** Edited in place. */
  players: Player[];
  /** Someone changed a pick, or a player came or went. */
  picked(): void;
  drop(): void;
}

/** Part of the card, and how to bring it up to date after any pick. */
interface Part {
  node: HTMLElement;
  refresh(): void;
}

/** Draws the form into `host`, and draws it again when a player is added or removed. Returns the Drop button. */
export function setupForm(host: HTMLElement, o: SetupOptions): HTMLButtonElement {
  const two = o.players.length > 1;
  const parts: Part[] = [];
  const go = button('go', 'Drop', o.drop);
  const refresh = (): void => {
    parts.forEach((p) => p.refresh());
    const short = o.players.findIndex((p) => p.boosts.length !== BOOSTS_EACH);
    go.disabled = short >= 0;
    setText(go, short < 0 ? 'Drop' : two ? `Player ${short + 1}: pick ${BOOSTS_EACH} boosts` : `Pick ${BOOSTS_EACH} boosts`);
  };
  const changed = (): void => {
    refresh();
    o.picked();
  };
  const again = (focus: string): void => {
    setupForm(host, o);
    o.picked();
    host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  };

  const form = el('div', two ? 'setup two' : 'setup');
  o.players.forEach((_, i) => {
    const marble = marblePick(o, i, changed);
    const boosts = boostPick(o, i, changed);
    parts.push(marble, boosts);
    if (!two) {
      form.append(marble.node, boosts.node);
      return;
    }
    const side = el('section', 'player');
    side.dataset.player = String(i + 1);
    const head = el('header', '');
    head.append(el('h2', 'cast', `Player ${i + 1}`), el('span', 'quiet', `Keys ${KEYS[i]!.join(' and ')}`));
    if (i > 0) {
      head.append(button('plain', 'Remove', () => {
        o.players.splice(i, 1);
        again('.add');
      }));
    }
    side.append(head, marble.node, boosts.node);
    form.append(side);
  });
  if (two) form.append(boostHelp(o.boosts));

  const foot = el('div', 'foot');
  foot.append(go);
  if (o.players.length < MAX_PLAYERS) {
    foot.append(button('plain add', 'Add a second player', () => {
      o.players.push(newPlayer(o));
      again('.player[data-player="2"] .ball[aria-pressed="true"]');
    }));
  }
  host.replaceChildren(form, foot);
  refresh();
  return go;
}

/** The next free marble, and the first two boosts, so a friend can sit down and drop. */
function newPlayer(o: SetupOptions): Player {
  const taken = o.players.map((p) => p.marble);
  const from = taken[0] ?? 0;
  const free = o.marbles.map((_, k) => (from + k + 1) % o.marbles.length).find((m) => !taken.includes(m)) ?? 0;
  return { marble: free, boosts: o.boosts.slice(0, BOOSTS_EACH).map((b) => b.id) };
}

function marblePick(o: SetupOptions, i: number, changed: () => void): Part {
  const player = o.players[i]!;
  const node = el('fieldset', 'pick');
  node.append(el('legend', 'cast', o.players.length > 1 ? 'Marble' : 'Your marble'));
  const row = el('div', 'marbles');
  const about = el('div', 'about');
  const balls = o.marbles.map((m, k) => {
    const b = button('ball', '', () => {
      player.marble = k;
      changed();
    });
    b.style.background = `radial-gradient(circle at 32% 28%, #fff 0 6%, transparent 22%), linear-gradient(135deg, ${m.look.base} 55%, ${m.look.swirl})`;
    row.append(b);
    return b;
  });
  node.append(row, about);
  const refresh = (): void => {
    balls.forEach((b, k) => {
      const owner = o.players.findIndex((p, j) => j !== i && p.marble === k);
      const name = o.marbles[k]!.name;
      b.disabled = owner >= 0;
      b.title = owner < 0 ? name : `${name}, taken by player ${owner + 1}`;
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(k === player.marble));
      b.replaceChildren(...(owner < 0 ? [] : [el('span', 'taken cast', `P${owner + 1}`)]));
    });
    const m = o.marbles[player.marble]!;
    const bars = el('div', 'bars');
    for (const [key, label] of STATS) {
      const bar = el('span', 'bar');
      bar.style.setProperty('--n', String(m.stats[key]));
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `${m.stats[key]} out of 5`);
      bars.append(el('span', '', label), bar);
    }
    about.replaceChildren(el('strong', 'cast', m.name), el('span', 'quiet', `Good at: ${m.goodAt.toLowerCase()}`), bars);
  };
  return { node, refresh };
}

function boostPick(o: SetupOptions, i: number, changed: () => void): Part {
  const player = o.players[i]!;
  const two = o.players.length > 1;
  const node = el('fieldset', 'pick');
  node.append(el('legend', 'cast', `Boosts: pick ${BOOSTS_EACH}`));
  const row = el('div', 'boost-row');
  const picks = o.boosts.map((def) => {
    const b = button('boost-pick', '', () => {
      // Picking a third swaps out the older pick, so there is never an error to read.
      if (player.boosts.includes(def.id)) player.boosts = player.boosts.filter((id) => id !== def.id);
      else player.boosts = [...player.boosts, def.id].slice(-BOOSTS_EACH);
      changed();
    });
    const name = el('strong', 'cast', def.name);
    const key = el('kbd', 'cast');
    b.append(name, key);
    // With two players the help sits once under both columns.
    if (!two) b.append(el('span', '', HELP[def.id] ?? def.does));
    row.append(b);
    return { b, key, id: def.id };
  });
  node.append(row);
  const refresh = (): void => picks.forEach(({ b, key, id }) => {
    const slot = player.boosts.indexOf(id);
    b.setAttribute('aria-pressed', String(slot >= 0));
    setText(key, slot < 0 ? '' : `Key ${KEYS[i]![slot]}`);
  });
  return { node, refresh };
}

function boostHelp(boosts: BoostDef[]): HTMLElement {
  const list = el('dl', 'boost-help');
  for (const def of boosts) {
    const item = el('div', '');
    item.append(el('dt', 'cast', def.name), el('dd', '', HELP[def.id] ?? def.does));
    list.append(item);
  }
  return list;
}
