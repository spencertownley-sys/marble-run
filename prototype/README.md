# Marble Run: Phase 0 prototype

```bash
npm install
npm run dev          # play while editing
npm run build        # one self-contained file: dist/index.html
npm test             # all checks, including races on every built-in level
npm run track        # rewrite the built-in levels in data/tracks from tools/layout.ts
npm run check-track  # how a level races, piece by piece (e.g. -- 200 kitchen-table)

npm run fairness             # the full fairness test. Only this counts as a pass
npm run fairness -- --time   # how long the full test will take on this computer
npm run fairness -- --quick  # a rough look in a few minutes, for everyday checks

npm run stat-worth   # what one more point of each stat is worth, piece by piece
```

Node 22.18 or newer. Tuning numbers live in `/data`. Race logic is in `src/sim` and never imports display code.

The full fairness test saves as it goes, so if it stops, run it again and it carries on. Changing any rule, number or track starts it over.

`--quick` only catches big problems.

## Playing

Open `dist/index.html` by double-clicking it. Nothing to install, and it works offline.

| Keys | What they do |
|---|---|
| `Esc` or `P` | Pause, and open the menu |
| `C` | Next camera. Your pick holds for 6 seconds, then the director takes over |
| `V` | Main view with two small windows, or main view only |
| `Space` | Skip the photo finish, after its first second |

Click a small window to swap it with the main view. The feedback form sends nothing: it makes a message to copy and paste.

## Building a track

Choose **Build a track**, then one of two ways.

**Snap together:** click pieces to add them after the one that is lit up. The finish line always stays on the end.

| Keys and mouse | What they do |
|---|---|
| Click, right-click | Pick a piece, remove a piece |
| Drag, right-drag, scroll | Look around, slide, zoom |
| Left and right arrows | Previous or next piece |
| `Q` or `E` | Turn the piece the other way |
| `F`, `R` | Steeper, gentler |
| `+`, `-` | Longer or shorter. Curves and funnels get wider or tighter, pegs gain or lose rows |
| `Space` | Drop a test marble at the picked piece |
| `Delete` | Remove the piece |
| `Ctrl+Z`, `Ctrl+Y` | Undo, redo |

**Free build:** pieces go anywhere, at any height, and green arrows mark every open end. The keys above still work, apart from these:

| Keys and mouse | What they do |
|---|---|
| Click a kit piece, then the room | Put it there. Point at a green arrow to join it. Click the kit piece twice to add it to the picked piece |
| Drag track, `Shift`-drag | Move it, raise or lower it |
| `Q`, `E` | Spin it, in the hand or in place |
| `Page Up`, `Page Down` | Higher, lower |
| `T`, `[`, `]` | Turn a curve the other way, bend it less or more |
| `J` | Join the gap to the nearest loose end |
| `X` | Break apart before the picked piece |
| `Esc` | Put back what is in the hand |

The **Free build** button opens a copy of a snapped track in free building. The snapped one stays as it was.

After each change the track is raced in the background, and the top bar says how long it takes, how wild it is, or what is wrong and where. Tracks are saved in this browser only. **Save file** makes a `.mrtrack` file a friend can open from **Your tracks**.

## Through the House

One long level, about 75 seconds, from an upstairs landing to the fridge. `tools/house.ts` lays the track and `data/places/house.json` lists the furniture, in real centimeters. Marbles never touch the furniture; cameras stay out of it and supports stand on it. It is taller than a player's own track may be, so it can't be copied into the builder.

## Designing a marble

Choose **Design a marble** on the main menu, or **+** beside the marbles on the picker. Every marble has 12 points over four stats, each from 1 to 5. In a race yours replaces the starter with the closest stats, so there are always eight. Marbles are saved in this browser only.

## How the display fits together

`src/app/session.ts` runs the countdown, race and photo finish with no display code. `src/main.ts` passes plain state (`src/app/contract.ts`) to the cameras in `src/view` and the words and buttons in `src/ui`. Those two never import each other. The builders' rules are in `src/app/draft.ts` (snap) and `src/app/free.ts` (free), on top of `making.ts` and `parts.ts`. `bridge.ts` fills gaps. The marble designer's rules are in `marbles.ts`. The automatic test races are in `src/app/tester.ts`, and `src/workshop.ts` joins them to the screen.

## Checking

`dist/index.html?seed=5&at=12` opens race 5 frozen at 12 seconds. Add `&level=kitchen-table` for the track, `&marble=gecko` to make the pick, `&two` for a second player, and `&layout=big` for the main view only.
