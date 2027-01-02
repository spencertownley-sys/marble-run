import type { FinalCard, HudActions, HudApi, HudState, Player } from '../app/contract.ts';
import type { MarbleDef } from '../sim/data.ts';
import { button, el } from './dom.ts';
import { addRace, feedbackText, load, raceLog, save, shouldAsk, type Again, type Answer } from './feedback.ts';
import { againButtons, feedbackForm, messageBox, type Draft } from './feedback-form.ts';
import { Countdown, PhotoFinish } from './moments.ts';
import { headline, resultsBody } from './results.ts';
import { setupForm } from './setup.ts';
import { Standings } from './standings.ts';
import { TopBar } from './top-bar.ts';
import { WindowFrames } from './window-frames.ts';

export { clockText, ordinal } from './format.ts';

/** Every word and button over the race, and the cards before and after it. */
export class Hud implements HudApi {
  private readonly marbles: MarbleDef[];
  private readonly actions: HudActions;
  private readonly standings: Standings;
  private readonly top: TopBar;
  private readonly frames: WindowFrames;
  private readonly countdown = new Countdown();
  private readonly photo: PhotoFinish;
  private readonly card = el('section', 'card panel');
  private readonly saved = load();
  private draft: Draft = { again: null, moment: '', name: '' };
  /** The same list `main.ts` holds. The setup card edits it in place. */
  private players: Player[] = [];

  constructor(host: HTMLElement, marbles: MarbleDef[], actions: HudActions) {
    this.marbles = marbles;
    this.actions = actions;
    this.standings = new Standings(marbles);
    this.top = new TopBar(() => actions.nextCamera(), () => actions.cycleLayout());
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

  showSetup(trackName: string, players: Player[]): void {
    this.players = players;
    const body = el('div', '');
    const go = setupForm(body, {
      marbles: this.marbles,
      players,
      picked: () => this.actions.picked(),
      drop: () => this.actions.drop(),
    });
    this.fill('', trackName, 'Pick a marble, then drop. Nobody can steer.', body);
    go.focus({ preventScroll: true });
  }

  hideCard(): void {
    this.card.hidden = true;
  }

  showPhoto(photo: { names: [string, string]; margin: number | null } | null): void {
    this.photo.show(photo);
  }

  showResults(card: FinalCard): void {
    this.players = card.players;
    addRace(this.saved, raceLog(card, this.marbles));
    const ask = shouldAsk(this.saved);
    save(this.saved);
    this.results(card, ask);
  }

  private results(card: FinalCard, ask: boolean): void {
    const { title, line } = headline(card, this.marbles);
    const go = button('go', 'Race again', () => this.actions.again());
    const foot = el('div', 'foot');
    foot.append(go, button('plain', 'Change marble', () => this.actions.change()));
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
    foot.append(copy, button('plain', 'Race again', () => this.actions.again()), button('plain', 'Change marble', () => this.actions.change()));
    this.fill('side', 'Thank you', 'Copy this and paste it to Spencer. Nothing has been sent.', ...nodes, foot);
    copy.focus({ preventScroll: true });
  }

  private fill(kind: '' | 'side', title: string, line: string, ...body: HTMLElement[]): void {
    this.card.className = `card panel ${kind}`;
    this.card.replaceChildren(el('h1', 'cast', title), el('p', '', line), ...body);
    this.card.hidden = false;
  }
}
