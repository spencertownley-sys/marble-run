import type { HudState } from '../app/contract.ts';
import { button, el, setHidden, setText } from './dom.ts';
import { clockText } from './format.ts';

/** Camera name, layout button and race clock, top right. */
export class TopBar {
  readonly node = el('div', 'top-bar');
  private readonly menu: HTMLButtonElement;
  private readonly camera: HTMLButtonElement;
  private readonly layout: HTMLButtonElement;
  private readonly shot = el('span', '');
  private readonly clock = el('div', 'clock panel cast');
  private readonly live = el('small', '', 'LIVE');
  private readonly time = el('span', '');

  constructor(nextCamera: () => void, cycleLayout: () => void, pause: () => void) {
    this.camera = button('hint panel', '', nextCamera);
    this.camera.append(el('b', '', 'C'), this.shot);
    this.camera.title = 'Next camera';
    this.layout = button('hint panel', '', cycleLayout);
    this.layout.append(el('b', '', 'V'), el('span', '', 'Layout'));
    this.layout.title = 'Change layout';
    this.clock.append(this.live, this.time);
    this.menu = button('hint panel', '', pause);
    this.menu.append(el('b', '', 'Esc'), el('span', '', 'Pause'));
    this.menu.title = 'Pause, and open the menu';
    this.node.append(this.menu, this.camera, this.layout, this.clock);
  }

  update(state: HudState, players: number): void {
    setHidden(this.node, state.phase === 'setup' || state.phase === 'photo');
    setHidden(this.menu, state.phase === 'over');
    // With two players both windows stay, so each can always see their marble.
    setHidden(this.layout, players > 1);
    setHidden(this.live, state.phase !== 'racing');
    if (this.shot.textContent !== state.cameraName) {
      this.shot.textContent = state.cameraName;
      this.camera.setAttribute('aria-label', `Camera: ${state.cameraName}. Press for the next one.`);
    }
    setText(this.time, clockText(state.seconds));
  }
}
