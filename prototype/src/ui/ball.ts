/** A flat drawing of a marble, with its colors and pattern. */
import type { MarbleDef } from '../sim/data.ts';

const NS = 'http://www.w3.org/2000/svg';
const make = (tag: string, attrs: Record<string, string | number>, ...inside: SVGElement[]): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...inside);
  return e;
};
let made = 0;

function pattern(look: MarbleDef['look']): SVGElement[] {
  const fill = look.swirl;
  if (look.pattern === 'band') return [make('path', { d: 'M-5 38 Q50 60 105 38 V62 Q50 84 -5 62 Z', fill })];
  if (look.pattern === 'stripes') return [[20, 8], [46, 14], [78, 9]].map(([x, w]) => make('path', { d: `M${x} -5 Q${x! - (50 - x!) * 0.6} 50 ${x} 105 H${x! + w!} Q${x! + w! - (50 - x!) * 0.6} 50 ${x! + w!} -5 Z`, fill }));
  if (look.pattern === 'dots') return [[30, 28, 11], [68, 24, 9], [50, 55, 13], [18, 62, 8], [82, 60, 9], [36, 86, 8], [68, 85, 9]].map(([cx, cy, r]) => make('circle', { cx: cx!, cy: cy!, r: r!, fill }));
  return [-34, 10, 54].map((x) => make('path', { d: `M${x} -5 C${x + 50} 25 ${x - 8} 70 ${x + 48} 105`, fill: 'none', stroke: fill, 'stroke-width': 13 }));
}

export function ballOf(look: MarbleDef['look']): SVGElement {
  const id = `ball${made++}`;
  const stop = (offset: string, color: string, opacity: number): SVGElement => make('stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
  return make('svg', { viewBox: '0 0 100 100', class: 'ball-art', 'aria-hidden': 'true' },
    make('defs', {},
      make('clipPath', { id: `${id}c` }, make('circle', { cx: 50, cy: 50, r: 50 })),
      make('radialGradient', { id: `${id}s`, cx: 0.38, cy: 0.3, r: 0.75 }, stop('0.45', '#000', 0), stop('1', '#000', 0.5)),
      make('radialGradient', { id: `${id}h`, cx: 0.5, cy: 0.5, r: 0.5 }, stop('0.2', '#fff', 0.9), stop('1', '#fff', 0))),
    make('g', { 'clip-path': `url(#${id}c)` },
      make('rect', { width: 100, height: 100, fill: look.base }), ...pattern(look),
      make('rect', { width: 100, height: 100, fill: `url(#${id}s)` }), make('ellipse', { cx: 33, cy: 24, rx: 17, ry: 12, fill: `url(#${id}h)` })));
}
