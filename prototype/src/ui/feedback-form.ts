/** The feedback card: one question, two optional lines, then a message to copy. */
import { button, el, setText } from './dom.ts';
import { AGAIN, type Again, type Answer } from './feedback.ts';

/** Three buttons for the one main question. */
export function againButtons(picked: (again: Again) => void, chosen: Again | null = null): HTMLElement {
  const row = el('div', 'again');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Do you want to go again?');
  const buttons = AGAIN.map((a) => {
    const b = button('choice cast', a, () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      picked(a);
    });
    b.setAttribute('aria-pressed', String(a === chosen));
    return b;
  });
  row.append(...buttons);
  return row;
}

/** What someone has typed so far. The form fills it in as they go, so going back to the results loses nothing. */
export interface Draft {
  again: Again | null;
  moment: string;
  name: string;
}

export function feedbackForm(draft: Draft, send: (answer: Answer) => void, back: () => void): HTMLFormElement {
  const form = el('form', 'feedback');
  const go = el('button', 'go');
  go.type = 'submit';
  const check = (): void => {
    go.disabled = draft.again === null;
    setText(go, draft.again === null ? 'Pick an answer first' : 'Show my message');
  };
  const moment = el('input', '');
  const name = el('input', '');
  moment.maxLength = 300;
  name.maxLength = 60;
  moment.autocomplete = name.autocomplete = 'off';
  moment.value = draft.moment;
  name.value = draft.name;
  moment.oninput = () => { draft.moment = moment.value; };
  name.oninput = () => { draft.name = name.value; };
  const foot = el('div', 'foot');
  foot.append(go, button('plain', 'Back to results', back));
  form.append(
    againButtons((a) => { draft.again = a; check(); }, draft.again),
    field('What was the best or worst moment? (optional)', moment),
    field('Your name (optional)', name),
    foot,
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    if (draft.again) send({ again: draft.again, moment: moment.value, name: name.value });
  };
  check();
  return form;
}

function field(label: string, input: HTMLInputElement): HTMLLabelElement {
  const l = el('label', '');
  l.append(el('span', '', label), input);
  return l;
}

/** The finished message, with a button that copies it. */
export function messageBox(text: string): { nodes: HTMLElement[]; copy: HTMLButtonElement } {
  const box = el('textarea', 'message');
  box.readOnly = true;
  box.value = text;
  box.rows = Math.min(10, text.split('\n').length + 1);
  box.setAttribute('aria-label', 'Your message');
  const said = el('p', 'said');
  said.setAttribute('role', 'status');
  const copy = button('go', 'Copy', () => {
    void copyText(box).then((ok) => {
      setText(copy, ok ? 'Copied' : 'Copy');
      setText(said, ok ? 'Now paste it to Spencer in any chat or email.' : 'Your browser blocked that. The text is selected, so copy it with Ctrl+C, or Cmd+C on a Mac.');
    });
  });
  return { nodes: [box, said], copy };
}

/** The clipboard needs permission that a page opened from disk may not have, so there is an older way behind it. */
async function copyText(box: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(box.value);
    return true;
  } catch {
    box.focus();
    box.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}
