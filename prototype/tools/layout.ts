/** npm run track: writes data/tracks/kitchen-table.mrtrack. Edit the list below to change the course. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataDir } from './node-data.ts';
import { Turtle } from './turtle.ts';

const red = { material: 'plastic', color: '#c4342b' };
const blue = { material: 'plastic', color: '#1e5aa8' };

// Laid out like seats in a theatre: high at the back, finish at the front, so cameras see every level.
const t = new Turtle([-75, 58, 104], 0);
t.add('start_gate', { slopeIn: 7, slopeOut: 7 });
t.add('ramp', { length: 64, slopeIn: 7, slopeOut: 3, widthIn: 18, taperIn: 34 });
t.add('straight', { length: 66, slopeIn: 3, slopeOut: 2.6 });
t.add('banked_curve', { radius: 16, angle: -180, bank: 20, slopeIn: 2.6, slopeOut: 2.6 }, blue);
t.add('straight', { length: 130, slopeIn: 2.6, slopeOut: 2.6 });
t.add('banked_curve', { radius: 16, angle: 900, bank: 18, slopeIn: 2.8, slopeOut: 2.8 }, blue);
t.add('straight', { length: 75, slopeIn: 2.6, slopeOut: 3 });
t.add('swirl_funnel', { turn: -1, rim: 20, gradeRim: 0.06, gradeHole: 1.1, exitTurn: 180, slopeOut: 7.5 }, red);
t.add('peg_field', { length: 104, rows: 18, rowGap: 4.4, pegStart: 11, slopeIn: 7.5, slopeOut: 7.5 });
t.add('curve', { radius: 15, angle: 180, slopeIn: 7.5, slopeOut: 2.8 }, blue);
t.add('spinner', { length: 46, slopeIn: 2.8, slopeOut: 3 });
t.add('straight', { length: 96, slopeIn: 3, slopeOut: 2.6 });
t.add('banked_curve', { radius: 16, angle: -900, bank: 18, slopeIn: 2.8, slopeOut: 2.6 }, blue);
t.add('straight', { length: 135, slopeIn: 2.6, slopeOut: 2.6 });
t.add('finish_line', { slopeIn: 2.6, slopeOut: 1 });

const track = t.toTrack('The Kitchen Table', '7f0e5d3a-2c41-4b8e-9a57-1d6b3c9e0a01');
for (const p of track.pieces) console.log(p.uid, p.type.padEnd(13), p.pos.map((v) => v.toFixed(1)).join(', '), `yaw ${p.rot[1]}`);
writeFileSync(resolve(dataDir, 'tracks/kitchen-table.mrtrack'), `${JSON.stringify(track, null, 2)}\n`);
