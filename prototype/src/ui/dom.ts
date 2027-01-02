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

/** Holding Enter or Space would press a button over and over, and then whatever button takes its place. One press is one press. */
export function ignoreHeldButtons(): void {
  window.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) e.preventDefault();
  }, { capture: true });
}

/** Writes only when the words change. The race screen calls these every frame. */
export const setText = (e: Element, text: string): void => {
  if (e.textContent !== text) e.textContent = text;
};

export const setHidden = (e: HTMLElement, hidden: boolean): void => {
  if (e.hidden !== hidden) e.hidden = hidden;
};
