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

`--quick` only catches big problems. It missed a 5-point failure of the boost-timing test, because it tries each second too few times.

## Playing

Open `dist/index.html` by double-clicking it. Nothing to install, and it works offline.

| Keys | What they do |
|---|---|
| `1` `2` | Player 1's boosts |
| `9` `0` | Player 2's boosts |
| `C` | Next camera. Your pick holds for 6 seconds, then the director takes over |
| `V` | Main view with two small windows, or main view only |
| `Esc` | Skip the photo finish, after its first second |

Click a small window to swap it with the main view. The feedback form sends nothing: it makes a message to copy and paste.

## How the display fits together

`src/app/session.ts` runs the countdown, race and photo finish with no display code. `src/main.ts` passes plain state (`src/app/contract.ts`) to the cameras in `src/view` and the words and buttons in `src/ui`. Those two never import each other.

## Checking

`dist/index.html?seed=5&at=12` opens race 5 frozen at 12 seconds. Add `&marble=gecko&boosts=grip,tailwind` to make the picks, `&two` for a second player, `&auto` to let the computer press the buttons, and `&layout=big` for the main view only.
