# Marble Run: Game Design

**Version:** 1.0
**Date:** December 31, 2026

All numbers here are **starting values** to tune by testing, not final balance.

---

## 1. The loop

1. **Build or pick** a track.
2. **Read the track.** The track card shows its steepness, curves, bumps and obstacles.
3. **Choose** a marble and boosts that suit it.
4. **Race** as a broadcast. Use your boosts at the right moment.
5. **Relive it** with replays and the photo finish.
6. **Unlock** something, then go back to 1.

Building feeds racing (new tracks to race) and racing feeds building (new ideas for what makes a race exciting).

---

## 2. Race rules

| Rule | Value |
|---|---|
| Marbles per race | 8, with computer teams filling empty slots |
| Length | About 15 to 90 seconds, set by the track |
| Boosts | 1 on tracks under 30 seconds, 2 on longer tracks, one use each |
| Start | Random gate order, all released together |
| Stuck marble | After 3 seconds nearly still, it gets a nudge. After two nudges, it returns to its last checkpoint |
| Out of the race | A third return to checkpoint |
| Finish | Time measured to 0.001 seconds. Closer than 0.0005 is a dead heat |
| Photo finish | Plays when the top two are within 0.05 seconds |

### What changes every race
Each race has a hidden **race seed** that sets the gate order, where each moving obstacle starts in its cycle, and any house surprise. Players never see it before the drop. This is what stops anyone from memorizing a track second by second.

---

## 3. Marble stats

Every marble spends exactly **12 points** across four stats, each from 1 to 5. That gives **85 possible builds**. Each stat helps in some places and hurts in others, so even one stat alone has no "always better" direction.

| Stat | High is good for | High is bad for |
|---|---|---|
| **Heft** | Holding its line in collisions, keeping speed against air drag | Gets less from boosts and powered bumpers, sinks into gravel |
| **Roll** | Keeping speed on flat sections | Funnels and tight curves, where it circles longer |
| **Grip** | Curves, banks and lifts | Very steep drops, where a slipping marble is faster |
| **Bounce** | Recovering speed off pegs and bumpers | Landing drops cleanly |

### 3.1 A physics note that matters
On the call I said a heavy marble "flies downhill." In real physics that is only partly true. **Weight alone doesn't make a marble roll downhill faster.** Heavy and light solid marbles speed up at the same rate. Weight matters for collisions and for pushing through air drag. Its cost is just as real: the same push moves a heavy marble less, so boosts and powered bumpers do less for it.

The steep-drop trade for Grip is real, though. A rolling marble puts part of its energy into spin. On a steep enough slope a low-grip marble slides instead, and gains speed faster. For a Grip 1 marble that starts at about 28 degrees.

So the stats map to physical values that genuinely change the race:

| Level | Heft: mass | Roll: rolling resistance | Grip: friction | Bounce: restitution |
|---|---|---|---|---|
| 1 | 3.0 g | 0.030 | 0.15 | 0.25 |
| 2 | 4.0 g | 0.024 | 0.25 | 0.35 |
| 3 | 5.0 g | 0.018 | 0.35 | 0.45 |
| 4 | 6.5 g | 0.013 | 0.45 | 0.55 |
| 5 | 8.0 g | 0.009 | 0.55 | 0.65 |

All marbles behave as solid spheres of the same size. A hollow one would speed up about 16% more slowly, which would be a hidden handicap.

### 3.2 Starter marbles

| Marble | Heft | Roll | Grip | Bounce | Good at |
|---|---|---|---|---|---|
| **Steady** | 3 | 3 | 3 | 3 | Nothing special, nothing terrible |
| **Cannonball** | 5 | 3 | 2 | 2 | Crowded tracks |
| **Glider** | 2 | 5 | 3 | 2 | Long flat runs |
| **Gecko** | 2 | 2 | 5 | 3 | Curves and lifts |
| **Pinball** | 2 | 3 | 2 | 5 | Pegs and bumpers |
| **Slick** | 4 | 4 | 1 | 3 | Steep drops |
| **Brawler** | 4 | 2 | 4 | 2 | Tight, bumpy pack racing |
| **Skipper** | 1 | 4 | 3 | 4 | Boosts, powered bumpers, gravel |

Sixteen more unlock through racing, for 24 in V1. Looks are separate from stats.

---

## 4. Boosts

> **Removed January 2, 2027.** Spencer took boosts out after playing the prototype. This section is kept as a record only.

### 4.1 Design rules
1. **State, not clock.** A boost works because of what your marble is doing.
2. **Every boost can be wasted.** Pressing at the wrong moment helps little or hurts.
3. **No targeting.** You can't aim at a rival, so a player who is out of it can't choose who wins.
4. **Mild catch-up.** Speed effects grow from 1.0x in the lead to 1.25x at two seconds behind.
5. **Readable.** The button glows when conditions are good. It never tells you the best moment.

### 4.2 The six boosts

| Boost | What it does | Best moment | How it goes wrong |
|---|---|---|---|
| **Tailwind** | A push forward | Start of a straight | Carries you too fast into the next curve |
| **Grip** | Hold the surface for 3 seconds | Entering a hard curve or lift | Does nothing on a straight |
| **Bounce Save** | Your next hard landing within 4 seconds loses far less speed | Just before a drop | Expires unused if there's no drop |
| **Anchor** | 60% heavier for 3 seconds | About to be hit in traffic | You sink into gravel, and a Tailwind does less |
| **Featherweight** | 40% lighter for 3 seconds | Gravel, powered bumpers, or just before a Tailwind | Any collision knocks you around |
| **Gate Call** | Flips the next junction for everyone who arrives after | When the other route suits you better | You may be sending rivals down the faster path |

Players start with Tailwind, Grip and Bounce Save. The rest unlock by winning.

---

## 5. Fairness tests

You asked for balance and for no "always press at 45 seconds." These tests make both measurable. They run by simulating races with no graphics.

### 5.1 Marble test
- Run at least 1,000 races on every built-in track with the 8 starter marbles.
- An even split is 12.5% each.
- **Across all tracks:** every marble must win 9.5% to 15.5%.
- **On a single track:** no marble may win more than 25%.
- **Every marble** must be the best pick on at least one built-in track.

### 5.2 Boost-timing test

> **Removed January 2, 2027.** Spencer took boosts out after playing the prototype. This test no longer runs.
- **Clock bot:** always boosts at a fixed second. Try every second of the race with 1,000 runs each, then re-run the best three with 4,000 fresh races each.
- **Random bot:** boosts at a random second.
- **Reading bot:** boosts when conditions are good.

| Check | Pass |
|---|---|
| Best clock bot compared with random bot | 2 points or less better |
| Reading bot compared with random bot | 4 to 10 points better |

The first check means **timing can't be memorized**. The second means **paying attention pays off, but doesn't decide the race**.

The re-run matters. With dozens of seconds tried, one will always look good by luck.

### 5.3 When to run them
After any change to a marble, boost, obstacle, piece or physics value. A failed test blocks the change.

---

## 6. Pieces and obstacles

### 6.1 Kit pieces (40 in V1, 12 in Phase 1)

| Family | Pieces | Phase 1 |
|---|---|---|
| Straights | Short, medium, long, steep | Short, medium, long |
| Curves | 45, 90, 180, banked 90, S-bend | 45, 90, 180 |
| Drops | Ramp, step, stair run, vertical tube | Ramp, vertical tube |
| Plastic classics | Swirl funnel, zigzag tower, wheel, clear tube, colored tower | Swirl funnel |
| Fun | Loop, jump, corkscrew, half-pipe | None |
| Junctions | Splitter, merger, switch gate, crossover | None |
| Lifts | Chain lift, screw lift | None |
| Structure | Start gate, finish line, checkpoint, supports, adapters (wood to plastic), flex piece | Start gate, finish line, flex piece |

The V1 list above names 34 pieces or part types. The remaining 6 slots are held for pieces that playtests show are missing.

**Loops:** a rolling marble needs a drop of at least 2.7 times the loop's radius to make it round. The builder shows a warning below 3.3 times, to leave room for friction.

### 6.2 Obstacles (8 in V1)

Phase 1 has the spinner arm and peg field. The rest arrive in Phase 2.

| Obstacle | What it does | Tends to favor |
|---|---|---|
| Spinner arm | Sweeps across the lane | Heft |
| Pendulum | Swings through, knocks marbles sideways | Heft, Grip |
| Peg field | Marbles bounce through pins, some of them powered | Bounce, low Heft |
| Drop gate | Opens and closes on a cycle | No one; pure drama |
| Whirl bowl | Marbles circle before dropping | Low Roll |
| Gravel patch | Slows everything, heavy marbles most | Roll, low Heft |
| See-saw | Tips as marbles cross | Whoever arrives second, once the leader has tipped it |
| Conveyor | Pushes along or against you | Grip |

---

## 7. Places

| Place | Feel | Signature | Phase |
|---|---|---|---|
| **Tabletop** | Warm wood, lamp light, close-up | Books and mugs as supports | 1 |
| **House** | Down the stairs, across the kitchen | Changing light, the cat and the dog | 2 |
| **Woods** | Roots, stones, a stream | Damp surfaces, falling leaves | 2 |
| **Garage** | Pegboard, tools, cold strip light | Metal parts, vice and shelf drops | 3 |
| **Beach** | Sand, driftwood, low sun | Sand slows, wet sand is fast | 3 |

### House surprises
| Event | Warning | Effect |
|---|---|---|
| Cat bats the track | Collar bell, 2 seconds ahead | Paw sweeps one open section |
| Dog bumps the table | Claws on the floor, 2 seconds ahead | Everything shakes for under half a second |

**Rules:** at most one per race, in about 1 race in 4. They hit a zone or everyone, never a chosen marble. They are off in league finals and the Daily Track, and can be switched off anywhere.

Morning light is visual only and never affects the race.

---

## 8. Teams and seasons

### 8.1 Computer teams
| Team | Style | Picks | Boost habit |
|---|---|---|---|
| **Junk Drawer** | Chaotic | Anything | Early and often |
| **Rug Burners** | Aggressive | High Heft | In traffic |
| **Sunday Drivers** | Patient | Balanced | Saves them, sometimes too long |
| **Porch Lights** | Smart | Best fit for the track | Reads the race well |
| **Loose Change** | Gamblers | Extreme builds | All or nothing |
| **Cellar Dwellers** | Lovable losers | Odd choices | Panics |
| **Second Helping** | Greedy | High Roll | Whenever in front |
| **The Understudies** | Copycats | Last race's winning build | Copies the leader |

Computer teams follow the same rules and point limits as you. No hidden speed.

### 8.2 League
- 8 teams race: yours plus seven computer teams. The eighth waits in reserve.
- A season is 8 rounds. You can assign your own tracks to rounds.
- Points: 10, 7, 5, 4, 3, 2, 1, 0. Most wins breaks a tie.
- The lowest computer team is relegated and the reserve team comes in.
- Rivalries form from close finishes, and the announcer remembers them.

---

## 9. Announcer

About 250 short lines across 22 events, stitched with team names. Each event needs several versions so it doesn't repeat within a race.

| Event group | Examples |
|---|---|
| Build-up | Track intro, favorite, rivalry |
| Race | Lead change, big pass, crash, stuck, comeback |
| Boosts | Well timed, wasted, saved too long |
| Finish | Clear win, photo finish, dead heat, upset |
| Season | Title race, relegation, first win |

**Sample lines**
- "Porch Lights take the lead on the stairs, and they had that planned since the kitchen."
- "Sunday Drivers still holding that boost. Any day now."
- "Too close to call. We're going to the photo."

One line at a time. Bigger moments interrupt smaller ones. Text captions are always available.

---

## 10. Unlocks

### 10.1 From racing
| Wins | Unlock |
|---|---|
| 1 | First new marble |
| 3 | Anchor boost |
| 6 | Featherweight boost |
| 10 | Gate Call boost |
| Every 3 after that | A new marble, up to 24 |
| Season title | Trophy and a unique look |

### 10.2 From building
Only **valid** tracks count: finishable, long enough, and clearly different from ones you've already been credited for.

| Milestone | Unlock |
|---|---|
| 1 valid track | Banked curve, S-bend, stair run |
| 3 valid tracks | Junctions |
| First Tricky track | Moving obstacles |
| 5 valid tracks | Place your own cameras |
| First Wild track | Loop, corkscrew, jump |
| 10 valid tracks, 3 of them Tricky or Wild | **Piece Designer** |
| Every new Tricky or Wild track | One new component |

### 10.3 Measuring "complicated"
| Part of the score | Points | Maximum |
|---|---|---|
| Different piece types | 2 each | 24 |
| Junctions | 5 each | 20 |
| Different obstacles | 4 each | 24 |
| Average lead changes in test races | 2 each | 20 |
| Use of the available height | 0 to 12 | 12 |

**Simple** under 35, **Tricky** 35 to 64, **Wild** 65 and up.

**Open Toybox** unlocks all parts for private building at any time. Tracks made with it can be raced locally and don't earn unlocks.

---

## 11. Ghosts and the Daily Track

### Ghost race
- A see-through replay of your best run on that exact version of the track.
- It never touches other marbles.
- Editing the track clears its ghosts.

### Daily Track
- Same course for everyone, changing at midnight UTC.
- Unlimited practice with random race seeds.
- **Three scored attempts**, each with its own seed that is the same for all players. Best time counts.
- All marbles and boosts are available, so unlocks give no advantage.

---

## 12. Piece Designer

Draw a path, choose a shape (channel, rail, tube or flat with walls), then set width, banking and material. The tool blocks pieces that are too tight for a marble or that overlap themselves. Custom pieces travel inside the tracks that use them.

They follow the same test before publishing as any other track.

---

## 13. V2: fantasy worlds

Giant courses with impossible scale. Design V1 so that places, materials and gravity are data, not code, and V2 becomes mostly new content.
