/** npm run track: writes data/tracks/kitchen-table.mrtrack. Edit the list below to change the course. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataDir } from './node-data.ts';
import { Turtle } from '../src/sim/turtle.ts';

const red = { material: 'plastic', color: '#c4342b' };
const blue = { material: 'plastic', color: '#1e5aa8' };

// Laid out like seats in a theatre: high at the back, finish at the front, so cameras see every level.
// `npm run fairness` is the judge of any change here.
// - Pegs start right after the gate and scatter the field.
// - The opening turn is wide, because front-runners always reach it at about the same second.
// - The spinner comes early. Its angle differs every race, so it shifts the timing of everything after it.
// - The wide spiral only costs speed at its mouth. The hard corners come later.
// - A second peg field before the finish lets a marble that is behind still win.
const t = new Turtle([-120, 90, 110.3], 0);
t.add('start_gate', { slopeIn: 7, slopeOut: 7.5 });
t.add('peg_field', { length: 139, rows: 26, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, slopeIn: 6.5, slopeOut: 6.5, widthIn: 18 });
t.add('ramp', { length: 36, slopeIn: 6.5, slopeOut: 3 });
t.add('banked_curve', { radius: 46, angle: -90, bank: 18, slopeIn: 3, slopeOut: 2.7 }, blue);
t.add('straight', { length: 10, slopeIn: 2.7, slopeOut: 2.6 });
t.add('banked_curve', { radius: 46, angle: -90, bank: 18, slopeIn: 2.6, slopeOut: 2.4 }, blue);
t.add('spinner', { length: 46, slopeIn: 2.4, slopeOut: 3.6 });
t.add('straight', { length: 99, slopeIn: 3.6, slopeOut: 3.0 });
t.add('banked_curve', { radius: 25, angle: 540, bank: 18, slopeIn: 1.9, slopeOut: 1.9 }, blue);
t.add('straight', { length: 88, slopeIn: 2.4, slopeOut: 3 });
t.add('swirl_funnel', { turn: -1, rim: 20, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 180, slopeOut: 3 }, red);
t.add('straight', { length: 105, slopeIn: 3, slopeOut: 3.4 });
t.add('curve', { radius: 15, angle: 180, slopeIn: 2.6, slopeOut: 2.4 }, blue);
t.add('straight', { length: 166, slopeIn: 2.6, slopeOut: 3.6 });
t.add('banked_curve', { radius: 20, angle: -180, bank: 18, slopeIn: 1.9, slopeOut: 1.9 }, blue);
t.add('straight', { length: 90, slopeIn: 2.4, slopeOut: 7 });
t.add('peg_field', { length: 117, rows: 21, rowGap: 4.4, pegGap: 4.3, poweredEvery: 4, pegStart: 11, slopeIn: 7, slopeOut: 8 });
t.add('finish_line', { slopeIn: 8, slopeOut: 1 });

save('kitchen-table', t, {
  name: 'The Kitchen Table',
  about: 'Pegs at both ends and a long roll in between. Nobody is safe until the last row.',
  id: '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a01',
  // From `npm run check-track`.
  seconds: 33,
});

function save(file: string, track: Turtle, o: { name: string; about: string; id: string; seconds: number; place?: string }): void {
  const raw = { ...track.toTrack(o.name, o.id), about: o.about, place: o.place ?? 'tabletop', test: { typicalSeconds: o.seconds } };
  writeFileSync(resolve(dataDir, `tracks/${file}.mrtrack`), `${JSON.stringify(raw, null, 2)}\n`);
}
