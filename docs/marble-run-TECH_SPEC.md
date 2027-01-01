# Marble Run: Technical Specification

**Version:** 1.0
**Date:** December 31, 2026
**Engine:** Unreal Engine 5.9 (released December 10, 2026)

---

## 1. Architecture

### 1.1 How the parts connect

```
Track file ──> Track assembler ──> Physics race (240 steps a second)
                                          │
Boost presses ────────────────────────────┤
                                          ▼
                                   Race recording
                          ┌───────────────┼───────────────┐
                          ▼               ▼               ▼
                    Live broadcast    Replays and     Ghosts, friends'
                    and announcer     photo finish    screens, Daily Track
```

**The one rule everything depends on:** exactly one machine runs the physics for a race. It writes a recording. Every screen, replay, ghost and online viewer plays that recording.

### 1.2 Stack

| Layer | Choice | Why |
|---|---|---|
| Engine | Unreal Engine 5.9 | Your choice. Also adds built-in tools for Claude Code |
| Game code | C++ for systems, Blueprints for wiring and look | Claude Code can read, write and test C++ as text |
| Physics | Chaos, fixed step | Built in |
| Tuning data | JSON imported to Data Tables | Balance changes without touching code |
| UI | UMG with CommonUI | Handles controller and mouse together |
| Audio | MetaSounds | Rolling sound driven by speed and surface |
| Online | Steam (lobbies, relay, Workshop, leaderboards, cloud saves) | No server to build or pay for in V1 |
| Source control | Git with LFS | Large art files |
| Fun test | Three.js and Rapier in a browser | Runs on your current PC, no Unreal needed |

### 1.3 Key decisions

**A. Record the race, don't re-simulate it.**
Unreal physics is not dependable for getting identical results on two computers. Developers on Epic's forums [report divergence](https://forums.unrealengine.com/t/chaos-async-not-deterministic-enough-for-network-prediction/729633) even with a fixed step. Recordings avoid the problem and are small: about 216 KB for a 90-second race before compression.
*Rejected:* sending only the seed and boost presses. Smaller, but results would differ between players.

**B. Build the world at 10 times real size.**
A real marble is 16 mm wide, which is small for a game physics engine. At 10x it is 16 cm. Gravity is also raised 10x, so races look and time exactly like real ones.
*Consequence:* camera depth of field must be set for the larger scale to keep the close-up miniature look.

**C. 240 physics steps a second, with continuous collision.**
At 3 meters a second, a marble moves 2.5 cm per step at 120 Hz, which is more than its own width, so it could pass through a thin wall. At 240 Hz it moves 1.25 cm.

**D. Steam only in V1, behind an interface.**
All online calls go through one interface, so mobile and browser can use a different service later.

**E. Tracks are data.**
A track is a small text file listing pieces and positions. This makes sharing, testing, version checks and Claude-written tracks simple.

---

## 2. What runs where

| Work | Your Revo Box | Claude Code in the cloud | Unreal machine |
|---|---|---|---|
| Phase 0 browser prototype | ✅ Play it | ✅ Build and test it | Not needed |
| Writing C++, track files, tuning data | ✅ | ✅ | ✅ |
| Compiling and running Unreal | ❌ | ❌ | ✅ |
| Placing art, lighting, materials | ❌ | ❌ | ✅ |
| Unreal fairness tests | ❌ | ❌ | ✅ |

### Unreal machine options

| Option | Needs | Notes |
|---|---|---|
| Cloud PC | Shadow PC Pro was $44.99 to $59.99 a month in November 2026 | Quickest start. Has monthly hour limits. Confirm US pricing |
| Mac | Epic lists 16 GB as the minimum, 32 GB and an M3 as recommended | Nanite needs M2 or newer. Test Windows builds separately |
| Windows PC | Epic recommends 32 GB RAM and a DirectX 12 card with 8 GB | Best long term. An RTX 2000 series or newer is needed for hardware Lumen |

> ⚠️ I'm assuming the Revo Box can't run the editor usably, based on 16 GB of shared memory and integrated graphics. Trying it costs only a download.

---

## 3. Code layout

| Module | Job |
|---|---|
| `MRCore` | Shared types, tuning data, race seed |
| `MRTrack` | Track files, piece library, assembly, validation, complexity score |
| `MRRace` | Race rules, marble body, boosts, obstacles, results |
| `MRReplay` | Recording, playback, ghosts, photo finish |
| `MRBroadcast` | Cameras, director, window layouts, announcer |
| `MRBuilder` | Snapping, flex piece, test drop, Piece Designer |
| `MRLeague` | Teams, seasons, computer racers, unlocks |
| `MROnline` | The online interface and its Steam version |
| `MRUI` | Screens and race overlay |
| `MRTests` | Automated tests and the fairness runner |

**Rule:** `MRRace` never depends on `MRBroadcast` or `MRUI`. Races must run with no graphics so the fairness tests can simulate thousands.

---

## 4. Physics

### 4.1 Project settings

```ini
[/Script/Engine.PhysicsSettings]
DefaultGravityZ=-9800.0
bTickPhysicsAsync=True
AsyncFixedTimeStepSize=0.0041667
bSubstepping=False
bSubsteppingAsync=False
```

> ⚠️ Epic still labels async physics experimental. Test these settings first thing in Phase 1. If they misbehave, step the race world manually at 240 Hz.

### 4.2 Marble body

| Property | Value |
|---|---|
| Radius | 8 units (16 cm across in the 10x world) |
| Continuous collision | On |
| Mass, friction, restitution | From the stat tables in Game Design section 3 |
| Rolling resistance | Custom force each step: `Crr × mass × gravity`, against motion |
| Air drag | Custom quadratic force, tuned so a mid-weight marble tops out near 3 m/s real scale on a 30-degree slope |
| Friction combine | Marble value times surface value |

Unreal has no built-in rolling resistance for spheres, so both forces run in the physics step, not the frame tick.

### 4.3 Surfaces

| Surface | Friction multiplier | Rolling multiplier |
|---|---|---|
| Wood | 1.0 | 1.0 |
| Colored plastic | 0.8 | 0.8 |
| Metal | 0.7 | 0.7 |
| Damp wood | 0.6 | 1.0 |
| Gravel | 1.2 | 3.0 |
| Dry sand | 1.1 | 4.0 |
| Wet sand | 0.9 | 1.2 |

Starting values. On gravel and dry sand, resistance also rises with mass.

---

## 5. Data model

### 5.1 Track
| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Permanent |
| `version` | Integer | Goes up on each save |
| `contentHash` | SHA-256 | Identifies the exact layout. Ghosts and scores link to it |
| `name`, `author`, `place` | Text | |
| `pieces[]` | List | Type, material, position, rotation, settings |
| `customPieces[]` | List | Piece Designer shapes used in this track |
| `cameras[]` | List | Optional builder-placed cameras |
| `test` | Object | Finish rate, typical time, lead changes, complexity |
| `status` | Draft or published | |

### 5.2 Race recording
| Field | Type |
|---|---|
| `trackHash`, `raceSeed`, `gameVersion` | Header |
| `racers[]` | Team, marble build, boosts, look |
| `frames[]` | 30 a second: position and rotation for each marble, 10 bytes each |
| `events[]` | Boosts, collisions, lead changes, checkpoints, finishes |
| `results[]` | Order and times |

Positions use 16 bits per axis over a 60-meter range, which gives about 1 mm of precision. Finish times come from the 240 Hz simulation, not the 30 Hz recording. For the photo finish, the last two seconds are also stored at 240 Hz.

### 5.3 Player save
Unlocked marbles, boosts and pieces; wins and build counts; league state; settings; ghost list. Stored locally and synced by Steam Cloud. Every save has a version number and an upgrade path.

---

## 6. Broadcast

### 6.1 Camera director
Every half second, each marble and each camera gets an interest score:

| Signal | Weight |
|---|---|
| Two marbles within one marble-width | High |
| Lead change in the last second | High |
| Marble about to reach an obstacle | Medium |
| Near the finish | Rises to highest |
| Your marble | Small constant bonus |
| Camera can't see its subject | Rejected |

- Hold each shot at least 2.5 seconds unless something bigger happens.
- Never cut to a view facing the opposite way down the track without an overhead shot between.
- Player camera choices always win for 6 seconds.

### 6.2 Cameras
| Camera | How it works |
|---|---|
| Trackside | Placed automatically about every 1.5 m real scale, on the outside of curves |
| Chase | Follows with a delay, pulled in if something blocks it |
| Marble's-eye | At the marble, but **doesn't spin with it** |
| Overhead | Frames the whole pack |
| Finish line | Fixed, square to the line |

### 6.3 Window cost control
Extra live views are the main performance risk.

| Setting | Main | Small windows |
|---|---|---|
| Resolution | Full, with upscaling | 640 × 360 |
| Frame rate | 60 | 30, taking turns |
| Lumen, motion blur | On | Off |

If the frame time goes over budget, drop to two windows, then one. Never slow the race.

### 6.4 Announcer
Race events go into a priority queue. A picker selects a line that fits and hasn't played recently, then joins it with a recorded team name. Lines live in a table with text, audio file and conditions, so captions always match.

---

## 7. Online

### 7.1 Friends and open races
- One player hosts. Traffic goes through Steam's relay, so home addresses stay private.
- The host runs the race and streams positions 30 times a second.
- Viewers display about 100 ms behind, to smooth over gaps.
- Boost presses go to the host with a timestamp. The host accepts one if it was valid within the last 200 ms.
- Boost windows last at least 0.75 seconds, so a slow connection doesn't decide races.
- Open races start after 20 seconds. Computer teams fill the empty slots.
- If the host leaves, the race ends with no result.

### 7.2 Why open races aren't globally ranked
The host could cheat. Results count for fun and unlocks only. Global rankings come from the Daily Track, where each score carries a recording that can be checked.

### 7.3 Free shortcut
Steam's Remote Play Together lets friends join couch play over the internet. That gives you online with friends as soon as couch play works, before any network code.

---

## 8. Speed targets

| Measure | Target |
|---|---|
| Frame rate | 60 fps at 1440p on an RTX 3060-class card with three small windows |
| Physics | Under 2 ms a frame with 8 marbles and a 150-piece track |
| Track load | Under 5 seconds |
| Largest track | 300 pieces |
| Memory | Under 8 GB total |

---

## 9. Safety and privacy

- Treat every downloaded track as untrusted. Limit file size, piece count and number ranges before loading.
- Custom pieces are shapes described by numbers. They never contain code.
- Text from players goes through Steam's text filter.
- No personal data beyond the Steam ID and display name.
- Leaderboard scores must include a recording.

---

## 10. Testing

| Level | What | How |
|---|---|---|
| Unit | Track files, scoring, points, unlocks | Unreal Automation tests |
| Physics | Slope, loop and curve results match expected values | Small test rigs |
| Fairness | Marble and boost-timing tests | Graphics-free simulation |
| Tracks | Every built-in track finishes at least 95% of the time | Graphics-free simulation |
| Broadcast | No camera inside walls, no shot under 2.5 s without cause | Replay checks |
| People | "One more race" test | Playtests |

```bash
UnrealEditor-Cmd MarbleRun.uproject -ExecCmds="Automation RunTests MarbleRun; Quit" -unattended -nullrhi -nosplash -log
```

---

## 11. Releases

| Stage | Where | Who |
|---|---|---|
| Prototype | Web page | You and friends |
| Development build | Zip file | You |
| Playtest | Steam Playtest | Invited people |
| Demo | Steam | Public |
| Release | Steam | Public |

Keep the previous Steam build on a separate branch so you can roll back in minutes. Old tracks must always load in new versions. A test loads one saved track from every past version.

---

## 12. Future platforms

- **Browser:** Unreal 5.9 added an [experimental browser export](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes?lang=en-US). It lacks Nanite, virtual shadow maps and hardware ray tracing, and is limited to 4 GB of memory. This corrects what I said on the call. It is worth testing in V2, and the Phase 0 prototype is a fallback.
- **Mobile:** needs a lighter renderer, one camera window and touch building.
- **For both:** avoid making Nanite or Lumen essential to how a track reads.
