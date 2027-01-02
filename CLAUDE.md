# CLAUDE.md: Marble Run

> Primary instructions for Claude Code. Read this whole file before writing any code.
> In the repo, save this as `CLAUDE.md` in the root and put the other documents in `/docs`.

---

## What this is

A PC marble racing game. The player snaps together a track in a realistic place, picks a marble, then watches the race as a live sports broadcast with several camera windows, an announcer and replays.

> **Changed January 2, 2027, by Spencer after playing the Phase 0 prototype:** boosts are removed, and the browser prototype now has menus, several levels and a track builder. Anything about boosts in `/docs` is history, not a plan. If another document disagrees with this file, this file wins.

**Owner:** Spencer. He is making it for himself first and may sell it on Steam later.
**The test for every feature:** does it make this moment better? You place the last piece, the view becomes a broadcast, the marbles drop, and you hope you picked the right one.

### Read these when relevant
| Doc | For |
|---|---|
| `docs/marble-run-PRD.md` | Scope, phases, targets |
| `docs/marble-run-GAME_DESIGN.md` | Every number and rule in the game |
| `docs/marble-run-TECH_SPEC.md` | Architecture and settings |
| `docs/marble-run-API_DESIGN.md` | File formats and the online interface |
| `docs/marble-run-UI_UX_NOTES.md` | Screens, controls, colors |

---

## Locked decisions

Don't change these without asking Spencer.

1. Players never steer marbles.
2. No boosts. Once the marbles drop, the player watches. Their choices are the track and the marble.
3. Every marble has 12 stat points. Unlocks are different, never stronger.
4. One machine simulates a race and records it. Everything else plays the recording.
5. The race seed stays hidden until the race ends.
6. Realistic places first. Fantasy worlds are V2.
7. Tracks stay private until the player publishes.
8. Track pieces are never sold. No betting. No loot boxes.
9. No AI-made art, music or voices in a build meant for sale until Spencer decides. Log any you add in `docs/AI_ASSETS.md`.

---

## Where work can run

| Environment | Can do | Can't do |
|---|---|---|
| Claude Code in the cloud | All of Phase 0. Writing C++, JSON and docs | Compile or open Unreal |
| Unreal machine | Everything in Phase 1 onward | |

**Never claim Unreal code works if it hasn't been compiled and run.** Say "written, not compiled" and list what to check.

---

## Stack

| Part | Phase 0 | Phase 1 onward |
|---|---|---|
| Engine | Three.js, TypeScript, Vite | Unreal Engine 5.9, C++ with Blueprints |
| Physics | `@dimforge/rapier3d-deterministic-compat` | Chaos, fixed 240 Hz |
| Tests | Vitest, plus a Node simulation script | Unreal Automation, plus a graphics-free runner |
| Online | None | Steam |

---

## Repo layout

```
marble-run/
├── CLAUDE.md
├── docs/
├── data/                     # Shared by both versions
│   ├── stats.json
│   ├── marbles.json
│   ├── pieces.json           # The builder's pieces and limits
│   ├── levels.json           # Built-in levels, in the order players see them
│   ├── surfaces.json
│   ├── obstacles.json
│   └── tracks/*.mrtrack
├── prototype/                # Phase 0
│   ├── index.html
│   ├── src/
│   │   ├── sim/              # Race rules and physics. No Three.js imports
│   │   │   ├── world.ts
│   │   │   ├── marble.ts
│   │   │   ├── turtle.ts     # Lays pieces end to end
│   │   │   ├── clearance.ts  # Finds track that runs into track
│   │   │   ├── obstacles.ts
│   │   │   ├── race.ts
│   │   │   └── recorder.ts
│   │   ├── app/              # Race session, builder logic, saved tracks. No display code
│   │   ├── workshop.ts       # Joins the builder's logic, camera and buttons
│   │   ├── view/             # Scene, cameras, director, windows
│   │   └── ui/               # Menus, picker, builder, overlay, results
│   ├── tools/fairness.ts     # Runs thousands of races in Node
│   └── tests/
└── game/                     # Phase 1 onward
    ├── MarbleRun.uproject
    ├── Config/
    ├── Content/
    └── Source/
        ├── MRCore/  MRTrack/  MRRace/  MRReplay/  MRBroadcast/
        ├── MRBuilder/  MRLeague/  MROnline/  MRUI/
        └── MRTests/
```

---

## Phase 0: Fun test (start here)

**Question to answer:** is picking a marble, watching the race and building your own track actually fun?
**Ends with:** a web page Spencer can send to friends.

### Step 0.1: Set up
- [ ] Vite and TypeScript project in `/prototype`, with strict mode and Vitest
- [ ] `/data` files from Game Design sections 3, 4 and 6
- [ ] A rule or test that fails if anything in `src/sim` imports from `view` or `ui`

**Done when:** `npm run build` and `npm test` pass.

### Step 0.2: Physics
- [ ] World at 10x scale: marble radius 0.08 m, gravity 98.1 m/s²
- [ ] Fixed 240 steps a second, continuous collision on
- [ ] Rolling resistance and air drag as forces each step
- [ ] Marble bodies built from their four stats
- [ ] Tests: a rolling marble on a gentle slope speeds up at about 5/7 of `g × sin(angle)` with drag and resistance off; same seed gives the same result twice; no marble escapes the track in 100 races

**Done when:** all three tests pass.

### Step 0.3: One good track
- [ ] A tabletop track of about 30 seconds: ramp, banked curve, swirl funnel, peg field, one spinner, long straight, finish
- [ ] 8 marbles, random gate order, stuck and reset rules
- [ ] The race seed controls gate order and the spinner's starting angle

**Done when:** at least 95% of marbles finish across 200 races, with 3 or more lead changes in a typical race.

### Step 0.4: Boosts (built, then removed on January 2, 2027)
- [ ] Tailwind, Grip and Bounce Save, each with its condition and failure case
- [ ] Catch-up scaling from 1.0x in the lead to 1.25x at 2 seconds behind
- [ ] Computer racers with random and reading behavior

### Step 0.5: Fairness runner
- [ ] `npm run fairness` runs the marble test from Game Design section 5 on every built-in track
- [ ] Prints a table and exits with an error if any limit fails

**Done when:** the test passes. **Tune `/data`, not the limits.** If a limit seems wrong, tell Spencer why.

### Step 0.6: Broadcast
- [ ] Main view plus two small windows
- [ ] Trackside, chase and marble's-eye cameras, with a simple director
- [ ] Standings, countdown and results
- [ ] Slow-motion photo finish when the top two are within 0.05 seconds

### Step 0.7: Playtest
- [ ] Two players on one keyboard
- [ ] Works in Chrome and Safari on a normal laptop
- [ ] A short feedback form with one main question: "Do you want to go again?"

### Step 0.8: Menus, levels and builder
- [ ] Main menu, pause, and a picker for track and marble
- [ ] Eight built-in levels, each one suiting a different marble
- [ ] Track builder: snap, turn, undo, automatic test race, test drop, save, open and save files

**Done when:** every level passes `tests/levels.test.ts`, the fairness test passes, and a track can be built, raced, closed and reopened.

### Step 0.9: Design a marble, free build, one house track
Spencer asked for these on January 2, 2027, before the Phase 0 gate. The browser versions are rough tests. Finished ones belong in Unreal.
- [ ] Marble designer: split the 12 points, pick colors and a pattern, name it. It takes the place of the starter most like it
- [ ] Free build beside Snap together: pieces anywhere, at any height, joined by hand or with **Join the gap**
- [ ] One long, rough race through the house, from simple shapes
- [ ] No designed marble is stronger than the starters, checked with `tools/stat-worth.ts`

**Done when:** each works from the menu, its tests pass, and the house is in the fairness run.

### Gate: stop and ask Spencer
- **7 of 10 testers want another race:** go to Phase 1.
- **Fewer:** don't start Unreal. Try in this order: sharper track choices, a no-stakes prediction such as calling the top three.

---

## Phase 1: First real race in Unreal

**Before starting:** Spencer needs a machine that runs Unreal 5.9.

### Connect Claude Code to the editor
Unreal 5.9 starts an experimental MCP server with the editor. Add `.mcp.json` to the repo root:

```json
{
  "mcpServers": {
    "unreal": { "type": "http", "url": "http://127.0.0.1:8000/mcp" }
  }
}
```

Claude Code must run on the same machine as the editor for this. If the tools don't appear, write the files normally and have Spencer compile.

### Steps
- [ ] **1.1** C++ project with the modules above. Git LFS for `.uasset`, `.umap`, textures and audio
- [ ] **1.2** Physics settings from Tech Spec section 4, plus the slope, loop and repeat tests
- [ ] **1.3** Load `.mrtrack` files and assemble them. 12 Phase 1 pieces, the spinner and the peg field, with simple shapes first
- [ ] **1.4** Race rules and recorder. The Phase 0 levels must pass the fairness tests here too
- [ ] **1.5** Cameras, director and small windows within the frame budget
- [ ] **1.6** Replay and photo finish from the recording
- [ ] **1.7** Builder: snap, rotate, undo, test drop, flex piece, save, load
- [ ] **1.8** Tabletop art: glass marbles, wood, lamp light, close-up depth of field
- [ ] **1.9** Three built-in tracks

**Done when:** Spencer can build a track, race it with a broadcast view and watch the photo finish, at 60 fps on the target card.

---

## Phase 2: Full solo game
- [ ] **2.1** All pieces, obstacles and marbles, each passing fairness tests as it lands
- [ ] **2.2** House, with morning light, the cat and the dog
- [ ] **2.3** Woods
- [ ] **2.4** Eight teams, league, seasons, relegation
- [ ] **2.5** Announcer with captions
- [ ] **2.6** Couch play for 2 to 4
- [ ] **2.7** Unlocks, complexity score, Open Toybox, ghosts
- [ ] **2.8** At least 12 built-in tracks across the three places

**Done when:** a full 8-round season is playable and saves correctly.

## Phase 3: Online and release
- [ ] **3.1** `IMROnline` with an offline version first, then Steam
- [ ] **3.2** Publish checks, browse, report
- [ ] **3.3** Daily Track and leaderboard with recordings
- [ ] **3.4** Friends races, then open races with computer teams filling slots
- [ ] **3.5** Piece Designer
- [ ] **3.6** Garage and Beach
- [ ] **3.7** Launch Checklist

---

## Conventions

- **C++:** Unreal style. Classes start with `MR`, such as `AMRMarble`, `FMRTrack`.
- **TypeScript:** strict, no `any`, small files.
- **Numbers live in `/data`.** No magic numbers for balance in code.
- **Units:** real centimeters in files. Apply the 10x scale in one place only, when loading.
- **Randomness:** always from the race seed. Never the engine's global random functions inside a race.
- **Commits:** one step or less each, with test results in the message.
- **Tests:** every bug fix gets a test.

---

## Watch out for

- **Rolling resistance isn't built in.** Without the custom force, marbles never slow down on flat track.
- **Mass alone won't make marbles faster downhill.** That is correct physics, not a bug.
- **Joints between pieces can kick marbles.** Overlap collision slightly or merge the track into one smooth surface after building.
- **Unreal command-line tools don't advance a game world by themselves.** Step it manually for the fairness runner, or run the game with `-nullrhi`.
- **Async physics is experimental in Unreal.** Forces must go in the physics callback, not `Tick`.
- **Small camera windows are expensive.** Turn off Lumen and motion blur for them and update them in turns.
- **Marble's-eye view must not spin with the marble.** It will make people sick.
- **Rapier promises matching results across machines only in its deterministic build.** Avoid `Math.sin` and `Math.cos` when setting up races, because they can differ between browsers.
- **Downloaded tracks are untrusted.** Check limits before creating anything.

---

## Not now

Don't build these unless Spencer asks: steering, fantasy worlds, mobile, a browser version of the full game, chat-joins for streamers, a web server, a store, laps, global live rankings.

---

## First prompt to use

> Read CLAUDE.md and the docs folder. Then do Phase 0, Steps 0.1 and 0.2. Stop and show me the test results before moving on.
