import type { HudState } from '../app/contract.ts';
import { button, el, setHidden, setText } from './dom.ts';
import { clockText } from './format.ts';

/** Camera name, layout button and race clock, top right. */
export class TopBar {
  readonly node = el('div', 'top-bar');
  private readonly camera: HTMLButtonElement;
  private readonly shot = el('span', '');
  private readonly clock = el('div', 'clock panel cast');
  private readonly live = el('small', '', 'LIVE');
  private readonly time = el('span', '');

  constructor(nextCamera: () => void, cycleLayout: () => void) {
    this.camera = button('hint panel', '', nextCamera);
    this.camera.append(el('b', '', 'C'), this.shot);
    this.camera.title = 'Next camera';
    const layout = button('hint panel', '', cycleLayout);
    layout.append(el('b', '', 'V'), el('span', '', 'Layout'));
    layout.title = 'Change layout';
    this.clock.append(this.live, this.time);
    this.node.append(this.camera, layout, this.clock);
  }

  update(state: HudState): void {
    setHidden(this.node, state.phase === 'setup' || state.phase === 'photo');
    setHidden(this.live, state.phase !== 'racing');
    if (this.shot.textContent !== state.cameraName) {
      this.shot.textContent = state.cameraName;
      this.camera.setAttribute('aria-label', `Camera: ${state.cameraName}. Press for the next one.`);
    }
    setText(this.time, clockText(state.seconds));
  }
}
