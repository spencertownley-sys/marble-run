# Marble Run: Phase 0 prototype

```bash
npm install
npm run dev          # play while editing
npm run build        # one self-contained file: dist/index.html
npm test             # all checks, including 200 races on the real track
npm run track        # rewrite data/tracks/kitchen-table.mrtrack from tools/layout.ts
npm run check-track  # how the track races, piece by piece (add a race count, e.g. -- 200)

npm run fairness             # the full fairness test. Hours. Only this counts as a pass
npm run fairness -- --time   # how long the full test will take on this computer
npm run fairness -- --quick  # a rough look in about 6 minutes, for everyday checks

npm run stat-worth   # what one more point of each stat is worth, piece by piece
npm run boost-map    # what each boost is worth, second by second
```

Node 22.18 or newer. Tuning numbers live in `/data`. Race logic is in `src/sim` and never imports display code.

The full fairness test saves as it goes, so if it stops, run it again and it carries on. Changing any rule, number or track starts it over.

Keys: `1` and `2` press your boosts, `C` changes camera.

For checking: `dist/index.html?seed=5&at=12&cam=free` opens race 5 frozen at 12 seconds. Cameras: `mine`, `chase`, `pack`, `free`. Add `&marble=gecko&boosts=grip,tailwind` to make the picks, and `&auto` to let the computer press your buttons.
