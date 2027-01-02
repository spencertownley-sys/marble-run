/** npm run track: writes every level in tools/levels.ts to data/tracks, and their order to data/levels.json. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { levels, toFile } from './levels.ts';
import { dataDir } from './node-data.ts';

for (const level of levels) writeFileSync(resolve(dataDir, `tracks/${level.id}.mrtrack`), `${JSON.stringify(toFile(level), null, 2)}\n`);
writeFileSync(resolve(dataDir, 'levels.json'), `${JSON.stringify(levels.map((l) => l.id))}\n`);
