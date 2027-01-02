import type { FinalCard, HudActions, HudApi, HudState, LevelCard, Player } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { button, el } from './dom.ts';
import { addRace, feedbackText, load, raceLog, save, shouldAsk, type Again, type Answer } from './feedback.ts';
import { againButtons, feedbackForm, messageBox, type Draft } from './feedback-form.ts';
import { designer } from './designer.ts';
import { buildChoice, homeMenu, keyHelp, marblesList, pauseMenu, tracksList } from './home.ts';
import { Countdown, PhotoFinish } from './moments.ts';
import { picker } from './picker.ts';
import { headline, resultsBody } from './results.ts';
import { Standings } from './standings.ts';
import { TopBar } from './top-bar.ts';
import { WindowFrames } from './window-frames.ts';

export { clockText, ordinal } from './format.ts';

/** Every word and button over the race, and the cards before and after it. */
export class Hud implements HudApi {
  /** The field, in racer order. */
  private marbles: MarbleDef[];
  private readonly actions: HudActions;
  private standings: Standings;
  private readonly top: TopBar;
  private readonly frames: WindowFrames;
  private readonly countdown = new Countdown();
  private readonly photo: PhotoFinish;
  private readonly card = el('section', 'card panel');
  private readonly saved = load();
  private draft: Draft = { again: null, moment: '', name: '' };
  private players: Player[] = [];

  constructor(host: HTMLElement, marbles: MarbleDef[], actions: HudActions) {
    this.marbles = marbles;
    this.actions = actions;
    this.standings = new Standings(marbles);
    this.top = new TopBar(() => actions.nextCamera(), () => actions.cycleLayout(), () => actions.pause());
    this.frames = new WindowFrames((index) => actions.swap(index));
    this.photo = new PhotoFinish(() => actions.skipPhoto());
    this.card.hidden = true;
    // Typing into the feedback form must never press a game key.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) {
      this.card.addEventListener(type, (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) e.stopPropagation();
      });
    }
    const hud = el('div', 'hud');
    hud.append(this.frames.node, this.standings.node, this.top.node, this.countdown.node, this.photo.node, this.card);
    host.append(hud);
  }

  update(state: HudState): void {
    this.standings.update(state, this.players);
    this.top.update(state, this.players.length);
    this.frames.update(state.windows);
    this.countdown.update(state.countdown);
  }

  showHome(): void {
    const menu = homeMenu(this.actions);
    this.fill('home', 'Marble Run', 'Pick a marble, drop it, and hope. Or make the track and the marble yourself.', menu);
    this.focus(menu);
  }

  setField(marbles: MarbleDef[], players: Player[]): void {
    this.players = players;
    if (marbles.every((m, i) => m === this.marbles[i])) return;
    this.marbles = marbles;
    const old = this.standings.node;
    this.standings = new Standings(marbles);
    old.replaceWith(this.standings.node);
  }

  showBuildChoice(): void {
    const body = buildChoice(this.actions);
    this.fill('middle', 'Build a track', 'You can take a snapped track into free build later.', body);
    this.focus(body);
  }

  showMarbles(own: MarbleDef[], keeps: boolean): void {
    const line = keeps ? 'Saved in this browser only.' : 'This browser won’t keep marbles. They last until you close the page.';
    this.fill('middle', 'Your marbles', line, ...marblesList(own, this.actions));
    this.focus(this.card);
  }

  showDesign(marble: MarbleDef, fresh: boolean): void {
    const body = el('div', '');
    designer(body, marble, fresh, this.actions);
    this.fill('middle', fresh ? 'Design a marble' : 'Change your marble', 'Every marble gets the same 12 points. Yours is different, never stronger.', body);
    if (fresh) this.card.querySelector<HTMLInputElement>('.name')?.focus({ preventScroll: true });
  }

  showPick(levels: LevelCard[], current: string, marbles: MarbleDef[], players: Player[]): void {
    const body = el('div', '');
    const go = picker(body, {
      marbles, levels, current, players,
      level: (id) => this.actions.level(id),
      drop: () => this.actions.drop(),
      build: () => this.actions.build(null),
      design: (id, player) => this.actions.design(id, player),
    });
    this.fill('wide', 'Set up a race', 'Nobody can steer, so the pick is everything.', body);
    this.card.prepend(button('plain back', 'Main menu', () => this.actions.home()));
    go.focus({ preventScroll: true });
  }

  showPause(own: boolean): void {
    const menu = pauseMenu(this.actions, own);
    this.fill('middle', 'Paused', 'The marbles will wait.', menu, keyHelp());
    this.focus(menu);
  }

  showTracks(own: LevelCard[], levels: LevelCard[], keeps: boolean): void {
    const line = keeps ? 'Saved in this browser only. Nobody else can see them.' : 'This browser won’t keep tracks. Save a file before you close the page.';
    this.fill('middle', 'Your tracks', line, ...tracksList(own, levels, this.actions));
    this.focus(this.card);
  }

  say(text: string): void {
    let line = this.card.querySelector<HTMLElement>('.said');
    if (!line) {
      line = el('p', 'said');
      line.setAttribute('role', 'status');
      this.card.append(line);
    }
    line.textContent = text;
  }

  private focus(inside: HTMLElement): void {
    inside.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }

  hideCard(): void {
    this.card.hidden = true;
  }

  showPhoto(photo: { names: [string, string]; margin: number | null } | null): void {
    this.photo.show(photo);
  }

  showResults(card: FinalCard): void {
    addRace(this.saved, raceLog(card, this.marbles));
    const ask = shouldAsk(this.saved);
    save(this.saved);
    this.results(card, ask);
  }

  private results(card: FinalCard, ask: boolean): void {
    const { title, line } = headline(card, this.marbles);
    const go = button('go', 'Race again', () => this.actions.again());
    const foot = el('div', 'foot');
    foot.append(go, button('plain', 'Change marble or track', () => this.actions.pick()));
    if (card.own) foot.append(button('plain', 'Edit this track', () => this.actions.editCurrent()));
    foot.append(button('plain', 'Main menu', () => this.actions.home()));
    const extra = [foot];
    if (ask) {
      const box = el('div', 'ask');
      box.append(el('p', '', 'A quick one for Spencer: do you want to go again?'), againButtons((a) => this.feedback(card, a)));
      extra.push(box);
    } else {
      foot.append(button('plain', 'Give feedback', () => this.feedback(card, null)));
    }
    this.fill('side', title, line, ...resultsBody(card, this.marbles), ...extra);
    go.focus({ preventScroll: true });
  }

  private feedback(card: FinalCard, start: Again | null): void {
    if (start) this.draft.again = start;
    const form = feedbackForm(this.draft, (answer) => this.message(answer), () => this.results(card, false));
    this.fill('side', 'Do you want to go again?', 'This stays on your computer until you paste it to Spencer.', form);
    form.querySelector<HTMLElement>(start ? 'input' : 'button')?.focus({ preventScroll: true });
  }

  private message(answer: Answer): void {
    this.saved.answers.push(answer);
    // Keep the name for next time, but not the rest.
    this.draft = { again: null, moment: '', name: answer.name };
    save(this.saved);
    const { nodes, copy } = messageBox(feedbackText(answer, this.saved));
    const foot = el('div', 'foot');
    foot.append(copy, button('plain', 'Race again', () => this.actions.again()), button('plain', 'Change marble or track', () => this.actions.pick()));
    this.fill('side', 'Thank you', 'Copy this and paste it to Spencer. Nothing has been sent.', ...nodes, foot);
    copy.focus({ preventScroll: true });
  }

  private fill(kind: 'home' | 'wide' | 'middle' | 'side', title: string, line: string, ...body: HTMLElement[]): void {
    this.card.className = `card panel ${kind}`;
    this.card.replaceChildren(el('h1', 'cast', title), el('p', '', line), ...body);
    this.card.hidden = false;
  }
}
