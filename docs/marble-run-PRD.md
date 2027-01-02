# Marble Run: Product Requirements Document

**Version:** 1.0
**Date:** December 31, 2026
**Owner:** Spencer Townley
**Status:** Draft for review
**Working title:** Marble Run (placeholder, see Open Questions)

**Companion docs:** Market Research, Game Design, Tech Spec, API Design, UI/UX Notes, CLAUDE.md, Launch Checklist

---

## 1. Overview

### 1.1 Problem
Marble builders let you make a track, press go and watch. After a few runs there is nothing left to do. Marble racing on YouTube solves this with teams, commentary and camera work, but you can't build the track or touch the race.

### 1.2 Solution
Marble Run is a PC game in Unreal Engine 5. You snap together a marble track in a realistic place, choose a marble, then watch the race as a live sporting event with several camera windows, an announcer and replays. During the race you get one or two well-timed boosts, so you are watching for your moment instead of only watching.

### 1.3 The best 60 seconds
You place the last piece. The view pulls back into a broadcast layout. Eight marbles drop, the announcer calls the first lead change, and you hold your boost because your marble is about to hit the stairs.

**Every feature is judged by whether it makes that minute better.**

### 1.4 Goals
- **Primary:** a game Spencer wants to keep playing, where building a track and racing it are both fun.
- **Secondary:**
  - Races feel like sport: close, readable and different each time.
  - Marbles and boosts have no dominant choice.
  - Friends can play on the couch and online.
  - The game could be sold on Steam without a rebuild.

### 1.5 Non-goals
- Steering the marble directly.
- Betting, wagering or random loot boxes, ever.
- Fantasy worlds, mobile and browser in V1.
- Global live rankings against strangers in V1.
- Selling track pieces or stat advantages.

---

## 2. Players

| | Primary: the builder-fan | Secondary: the couch friend | Secondary: the track sharer |
|---|---|---|---|
| **Who** | Spencer, and people like him who grew up with marble kits | Someone handed a controller at a party | A player who mostly builds |
| **Wants** | To finish a track and see it raced properly | To understand it in 30 seconds and yell at a marble | Their track raced by other people |
| **Frustration** | Clunky builders, nothing to do after pressing go | Rules, menus, tutorials | Junk tracks burying good ones |
| **Session** | 30 to 90 minutes | 10 minutes | An hour or more |

---

## 3. Requirements

**Source key:** *You* = said in the interview. *Picked* = an idea you approved. *Proposed* = my addition, easy to cut.

### 3.1 Track builder
> As a builder, I want to snap kit pieces together quickly, so that I finish tracks instead of fighting the tool.

> **Added January 2, 2027:** players choose **Snap together** or **Free build** before they start. Both are in the browser prototype.

- [ ] Free build: put pieces anywhere, at any height, then drag, spin, raise and join them *(You)*
- [ ] Design your own marble from the usual 12 points, with your own colors, pattern and name *(You)*
- [ ] Kit pieces in wood and colored plastic snap together magnetically *(You)*
- [ ] A flex piece spans gaps between two ends that don't line up, including height gaps *(Proposed)*
- [ ] Rotate, duplicate, undo and redo each take one key or button *(Proposed)*
- [ ] Test-drop a marble from any piece, not only the start *(Proposed)*
- [ ] A speed line shows where a marble will be slow, fast or likely to fly off *(Proposed)*
- [ ] Loops show the drop height they need before you test *(Proposed)*
- [ ] A new player can finish a working 6-piece track in under 5 minutes

### 3.2 Obstacles
> As a builder, I want obstacles that mess with the race, so that no lead is safe.

- [ ] Eight obstacle types in V1 *(You)*
- [ ] Moving obstacles start at a different point in their cycle each race
- [ ] Every obstacle helps some marbles and hurts others

### 3.3 Marbles
> As a player, I want to try different marbles, so that my choice matters without one being best.

- [ ] Four stats, and every marble has the same total points *(You)*
- [ ] Unlocked marbles are different, never stronger *(You)*
- [ ] Every marble passes the fairness test in Game Design section 5
- [ ] Players can put a name on a marble *(Proposed)*

### 3.4 Boosts

> **Removed January 2, 2027.** Spencer took boosts out after playing the prototype. Nothing here is planned, and mentions of boosts elsewhere in this document are out of date too.
> As a racer, I want one or two chances to affect the race, so that I'm waiting for my moment.

- [ ] Pick boosts before the race, after seeing the track *(You)*
- [ ] Boosts depend on what your marble is doing, never on the clock *(You)*
- [ ] No boost targets a chosen rival *(Proposed, prevents players deciding who else wins)*
- [ ] A bot that always boosts at the same second gains no real edge *(You, tested in Game Design 5.2)*

### 3.5 Race broadcast
> As a viewer, I want several angles at once, so that it feels like live sport.

- [ ] Main view plus up to three smaller live windows *(You)*
- [ ] Automatic camera director, with manual switching at any time *(You)*
- [ ] Trackside, chase, marble's-eye, overhead and finish-line cameras *(You)*
- [ ] Live standings, gaps and boost status on screen
- [ ] Instant replays and a slow-motion photo finish *(Picked)*
- [ ] Announcer calls lead changes, crashes, boosts and the finish *(You)*
- [ ] Races run about 15 to 90 seconds depending on the track *(You)*

### 3.6 Places
> As a player, I want to race in real places, so that each track feels like it lives somewhere.

- [ ] Tabletop, House and Woods *(You)*
- [ ] Garage and Beach *(Proposed, to fill your "couple of others")*
- [ ] The House changes: morning light, a cat that bats the track, a dog that bumps the table *(Picked)*
- [ ] House surprises are announced first, hit a zone instead of a chosen marble, and can be turned off

### 3.7 Solo play
> As a solo player, I want rivals with personality, so that a season has a story.

- [ ] Eight computer teams with their own styles *(You)*
- [ ] Leagues and seasons with standings and relegation *(You)*
- [ ] Free building and testing with no race required *(You)*
- [ ] Ghost race against your best run on any track *(Picked)*

### 3.8 Playing with people
- [ ] 2 to 4 players on one screen *(You)*
- [ ] Private online races with friends *(You)*
- [ ] Open online races with strangers, with computer teams filling empty slots *(You)*
- [ ] Daily Track: same course for everyone, shared leaderboard *(Picked)*

### 3.9 Unlocks
- [ ] Winning races unlocks marbles and boosts *(You)*
- [ ] Building tracks unlocks pieces and builder tools *(You)*
- [ ] Harder tracks unlock better components, and junk tracks don't count *(You)*
- [ ] The Piece Designer unlocks for experienced builders *(You)*
- [ ] An "Open Toybox" switch unlocks every part for private building *(Proposed)*

### 3.10 Sharing
- [ ] Tracks stay on your machine until you choose Publish *(You)*
- [ ] Published tracks can be browsed, raced, liked and reported
- [ ] A track must be finishable before it can be published *(Proposed)*
- [ ] You can unpublish at any time

---

## 4. Feature list by phase

### Phase 0: Fun test (browser prototype, no Unreal needed)
| # | Feature | Priority |
|---|---|---|
| 1 | One tabletop track, 8 marbles, 3 boosts | P0 |
| 2 | Main view plus two camera windows | P0 |
| 3 | Balance and boost-timing test script | P0 |

**Why first:** you raised the biggest risk yourself, that picking a marble and watching may not be fun. This answers it before any Unreal work.

### Phase 1: First real race (Unreal)
| # | Feature | Priority |
|---|---|---|
| 4 | Tabletop place, 12 pieces, 2 obstacles (spinner and peg field), 3 built-in tracks | P0 |
| 5 | Marble physics and stats | P0 |
| 6 | Broadcast layout and camera director | P0 |
| 7 | Replays and photo finish | P0 |
| 8 | Basic builder: snap, test, save, load | P0 |

### Phase 2: The full solo game
| # | Feature | Priority |
|---|---|---|
| 9 | 40 pieces, 8 obstacles, 6 boosts, 24 marbles | P0 |
| 10 | House and Woods, with House surprises | P0 |
| 11 | Computer teams, league and seasons | P0 |
| 12 | Announcer | P0 |
| 13 | Couch play for 2 to 4 | P0 |
| 14 | Unlocks and ghost races | P0 |

### Phase 3: Online and release
| # | Feature | Priority |
|---|---|---|
| 15 | Publish and browse tracks | P0 |
| 16 | Daily Track and leaderboard | P0 |
| 17 | Online with friends | P0 |
| 18 | Piece Designer | P0 |
| 19 | Garage and Beach | P1 |
| 20 | Open online races | P1 |
| 21 | Steam release | P0 |

### V2
Fantasy worlds with giant courses, mobile, browser, chat-joins for streamers, laps, elimination races.

### Out of scope
| Feature | Reason |
|---|---|
| Steering | Turns it into a different genre with stronger rivals |
| Betting or loot boxes | Bad for players, and brings legal and store problems |
| Paid track pieces | The most resented part of Marbles on Stream |

---

## 5. Success measures

| Measure | Target | How measured |
|---|---|---|
| "One more race" | At least 7 of 10 playtesters ask for another without prompting | Phase 0 and Phase 1 playtests |
| First track finished | Under 5 minutes for a new player | Timed playtest |
| Marble fairness | Every starter build wins 9.5% to 15.5% of 8-marble races across the track pool | Simulation |
| No solved boost timing | Best fixed-second bot gains 2 points or less over a random-second bot | Simulation |
| Close racing | At least 3 lead changes in a typical race over 30 seconds | Simulation |
| Smooth broadcast | 60 fps at 1440p with three camera windows on an RTX 3060-class card | Profiling |
| Personal | Spencer has built 10 tracks he likes | Track library |

> ⚠️ These targets are starting points I chose. Adjust them after Phase 0.

---

## 6. Risks

| # | Risk | Impact | What we do |
|---|---|---|---|
| 1 | Watching plus one or two boosts still isn't fun | High | Phase 0 tests exactly this. If it fails, change the design before Unreal |
| 2 | **Your current PC can't run Unreal comfortably.** Epic recommends 32 GB RAM and 8 GB of graphics memory. The Revo Box has 16 GB and, as far as I know, only integrated graphics | High | Phase 0 needs no Unreal. Before Phase 1, choose a cloud PC, a capable Mac or a new PC |
| 3 | Unreal physics doesn't repeat exactly between computers | High | One machine runs the race and records it. Everyone else watches the recording |
| 4 | Three live camera windows are slow to draw | Medium | Lower resolution and frame rate for small windows, with a fallback layout |
| 5 | Balance breaks as pieces are added | Medium | Fairness test runs on every new piece, marble and boost |
| 6 | Few strangers online | High | Computer teams, ghosts and Daily Track work without a crowd |
| 7 | Backlash over AI art or voices | High if sold | Decide before final assets. Log every AI-made asset |
| 8 | Scope: this is a big game for one person | High | Each phase ends in something playable, and you can stop at any of them |

---

## 7. Open questions

1. **What will run Unreal?** Cloud PC, your Mac if it is recent enough, or a new PC. This blocks Phase 1, not Phase 0.
2. **Who is the announcer?** You, a friend, a hired voice, or an AI voice. AI must be disclosed on Steam.
3. **AI art in a version you sell?** Private builds are unaffected.
4. **Final name.** "Marble Run" is already taken on Steam.
5. **Freemium or a low one-time price with a free demo?** The numbers favor the second. See Market Research section 5.
6. **Are Garage and Beach the right extra places?**
7. **Release under Stray Dart Studios?**
