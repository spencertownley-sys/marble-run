export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};

export const button = (className: string, text: string, act: () => void): HTMLButtonElement => {
  const b = el('button', className, text);
  b.type = 'button';
  b.onclick = act;
  return b;
};

/** Writes only when the words change. The race screen calls these every frame. */
export const setText = (e: Element, text: string): void => {
  if (e.textContent !== text) e.textContent = text;
};

export const setHidden = (e: HTMLElement, hidden: boolean): void => {
  if (e.hidden !== hidden) e.hidden = hidden;
};
