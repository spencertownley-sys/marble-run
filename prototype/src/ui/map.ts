/** A small drawing of a track from above. */
import type { Outline } from '../app/contract.ts';

const NS = 'http://www.w3.org/2000/svg';
const make = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export function mapOf(o: Outline): SVGElement {
  const svg = make('svg', { viewBox: o.box.join(' '), class: 'map', 'aria-hidden': 'true' });
  // Lines stay the same weight on screen however big the track is.
  const size = Math.max(o.box[2], o.box[3] * 1.6);
  for (const b of o.bowls) svg.append(make('circle', { cx: b.x, cy: b.y, r: b.r, class: 'bowl' }), make('circle', { cx: b.x, cy: b.y, r: b.r * 0.22, class: 'hole' }));
  for (const run of o.runs) svg.append(make('polyline', { points: run.map((p) => p.join(',')).join(' '), 'stroke-width': Math.max(5, size * 0.03) }));
  for (const [x, y] of o.pegs) svg.append(make('circle', { cx: x, cy: y, r: Math.max(0.6, size * 0.006), class: 'peg' }));
  for (const [x, y] of o.spinners) {
    const r = Math.max(3, size * 0.028);
    svg.append(make('circle', { cx: x, cy: y, r, class: 'spin' }));
  }
  const start = o.runs[0]?.[0];
  if (start) svg.append(make('circle', { cx: start[0], cy: start[1], r: Math.max(3, size * 0.026), class: 'start' }));
  return svg;
}
