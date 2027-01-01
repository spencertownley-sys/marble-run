# Marble Run: Phase 0 prototype

```bash
npm install
npm run dev          # play while editing
npm run build        # one self-contained file: dist/index.html
npm test             # all checks, including 200 races on the real track
npm run track        # rewrite data/tracks/kitchen-table.mrtrack from tools/layout.ts
npm run check-track  # how the track races, piece by piece (add a race count, e.g. -- 200)
```

Node 22.18 or newer. Tuning numbers live in `/data`. Race logic is in `src/sim` and never imports display code.

For checking: `dist/index.html?seed=5&at=12&cam=free` opens race 5 frozen at 12 seconds. Cameras: `pack`, `chase`, `free`.
