# Marble Run: UI and UX Notes

**Version:** 1.0
**Date:** December 31, 2026

---

## 1. The idea

**A toy box that turns into a TV broadcast.**

- **Building** is quiet and close. Warm light, wooden clicks, almost no interface.
- **Racing** is live sport. Score bug, windows, captions, energy.
- The switch between them is the signature moment: you place the finish line, the room dims, the overlay slides in and the announcer starts.

### Principles
1. **The track is the hero.** Interface stays at the edges.
2. **Anyone can follow a race.** A newcomer should know who is winning within three seconds.
3. **Hands stay on the controller.** Every action works without a mouse.
4. **Never punish trying.** Undo everything, test anytime.

---

## 2. Look

| Token | Value | Use |
|---|---|---|
| Ink | `#16202B` | Overlay panels, dark text |
| Paper | `#F6F3EC` | Light panels, text on ink |
| Signal yellow | `#F2B632` | Your marble, main buttons, boost ready |
| Kit red | `#C4342B` | Warnings, plastic parts |
| Kit blue | `#1E5AA8` | Links, plastic parts |
| Kit green | `#22784A` | Success, plastic parts |
| Slate | `#5B6673` | Secondary text on paper |
| Mist | `#A9B4C0` | Secondary text on ink |

Every text pairing above meets the 4.5:1 contrast standard: paper on ink, ink on yellow, paper on red, blue or green, slate on paper, mist on ink.

| Type | Font | Use |
|---|---|---|
| Broadcast | Barlow Condensed, semibold | Standings, times, team names |
| Reading | Barlow | Menus, captions, help |
| Times | Barlow with fixed-width numbers | So digits don't jump |

**Shape:** square corners on broadcast graphics, 8 px rounded on builder panels.
**Motion:** broadcast graphics slide in 200 ms. Pieces snap in 80 ms with a wooden click.
**Text size:** nothing under 24 px at 1080p on the race screen, because couch players sit far away.

---

## 3. Screen map

```
Home (toy shelf)
├── Race
│   ├── Quick race ──> Setup ──> Broadcast ──> Results ──> Replay
│   ├── League ──> Season table ──> Next round
│   ├── Daily Track
│   ├── Ghost race
│   └── Play with others ──> Couch / Friends / Open race
├── Build
│   ├── My tracks (drafts and published)
│   ├── Builder ──> Test ──> Publish
│   └── Piece Designer (unlocks later)
├── Browse tracks
├── Marble case (collection and unlocks)
└── Settings
```

No sign-in screen. Steam already knows who you are.

---

## 4. Screens

### 4.1 Home
**Purpose:** get into a race or a build in one press.
**Layout:** a wooden shelf in a real room. Each item is a mode: a half-built track, a trophy, a jar of marbles, a small TV showing the Daily Track.
**Main action:** Continue (last track or next league round).
**First visit:** skip this. Go straight to a race on a built-in track, then into the builder with that same track open.

### 4.2 Builder

```
┌──────────────────────────────────────────────────────────┐
│ Stairs to the Kitchen   [Undo][Redo]     Tricky · ~34 s  │
│                                                          │
│                                                          │
│              (the track, full screen)                    │
│                 speed line on track:                     │
│                 blue slow, yellow fast, red may fly off  │
│                                                          │
│                                                          │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Straights  Curves  Drops  Classics  Fun  Obstacles   │ │
│ │ [▭] [▬] [╱] [◜] [◝] [◎] [⇄] […]                      │ │
│ └──────────────────────────────────────────────────────┘ │
│ (A) Place  (B) Remove  (LB/RB) Turn  (X) Drop here  (Y) Race │
└──────────────────────────────────────────────────────────┘
```

> **Added January 2, 2027:** the builder opens with a choice. **Snap together** works as described here. In **Free build**, a piece follows the pointer, turns green when it will join an end, and open ends carry green arrows.

- The next piece appears attached to the open end, so holding one button builds a track.
- Valid snap: the piece turns solid with a click. Invalid: a faint red outline and one short reason, such as "Too low for this loop."
- Two ends close but not touching? A prompt offers the flex piece.
- **Drop here** releases a test marble at the selected piece.
- The speed line uses dashes and arrows as well as color.

**Empty state:** a start gate and one ramp already placed, with "Add a curve."

### 4.3 Race setup

> **Changed January 2, 2027:** there are no boosts to pick. In the browser prototype, the left side picks the track and the right side picks the marble.

```
┌──────────────────────────────────────────────────────────┐
│ STAIRS TO THE KITCHEN            House, morning · ~34 s  │
│                                                          │
│ TRACK          YOUR MARBLE           BOOSTS (pick 2)     │
│ Steep  ●●●○○   ◀  GECKO  ▶           [Tailwind    ✓]     │
│ Curves ●●●●○   Heft   ██             [Grip        ✓]     │
│ Bumps  ●●○○○   Roll   ██             [Bounce Save  ]     │
│ Traffic●●●○○   Grip   █████          [Anchor  locked]    │
│                Bounce ███                                │
│                                                          │
│                          [ DROP ]                        │
└──────────────────────────────────────────────────────────┘
```

- Track traits line up with stats, so the choice makes sense without a tutorial.
- Never show a "recommended" marble. Working it out is the game.
- Couch play: up to four columns, each player ready separately.

### 4.4 Race broadcast

```
┌──────────────────────────────────────────────────────────┐
│ ┌────────────┐                              LIVE  0:21.4 │
│ │1 PORCH     │                                           │
│ │2 YOU  +0.3 │                                           │
│ │3 RUG  +0.4 │          MAIN CAMERA                      │
│ │4 JUNK +0.9 │                                           │
│ │5 …         │                                           │
│ └────────────┘                                           │
│                              ┌──────┐┌──────┐┌──────┐    │
│ "Gecko holding that boost."  │Marble││Finish││Above │    │
│ (A) TAILWIND ●  (B) GRIP ○   └──────┘└──────┘└──────┘    │
└──────────────────────────────────────────────────────────┘
```

| Element | Behavior |
|---|---|
| Standings | Rows slide when positions change. Yours has a yellow edge |
| Small windows | Press to swap with the main view |
| Boost buttons | Hollow: poor conditions. Filled: good conditions. Crossed out: used |
| Captions | Always match the announcer |
| Your marble | A yellow ring and small arrow, visible in every view |

**Layouts:** Broadcast (default), Big Picture (main only), Control Room (four equal views). One button cycles them.

### 4.5 Photo finish
1. Everything slows as the first marble reaches the line.
2. The finish camera fills the screen and holds.
3. A line sweeps across. The announcer waits.
4. The gap appears: **0.012**. Then the winner.

Skippable after one second.

### 4.6 Results
**Top:** podium, times, biggest moment of the race as a looping clip.
**Middle:** what you unlocked, if anything.
**Main action:** Race again. **Also:** Watch replay, Change marble, Edit track.

### 4.7 League table
Standings with form, points, and the relegation line marked. Next round shows the track and your rival. Teams have a badge, color and one-line personality.

### 4.8 Marble case
A drawer of marbles under glass. Pick one up and turn it in the light. Locked ones are frosted shapes with how to earn them. Name your marble here.

### 4.9 Publish
1. **Testing:** watch 20 fast test races run.
2. **Pass:** choose a thumbnail, then Friends only or Public.
3. **Fail:** the camera flies to where marbles get stuck: "Most marbles stop here."

Drafts show a lock and the words "Only you can see this."

### 4.10 Browse tracks
Cards with a moving preview, place, length, difficulty and likes. Filters: place, difficulty, length, new, most raced.
**Offline:** show downloaded tracks and say the rest need a connection.
**Nothing found:** offer to clear filters or build one.

### 4.11 Daily Track
Track preview, three attempt markers, your best time, friends first and then everyone. Practice doesn't use attempts.

---

## 5. Controls

| Action | Controller | Keyboard and mouse |
|---|---|---|
| Boost 1 / Boost 2 | A / B | 1 / 2 |
| Next camera | RB | C |
| Change layout | Y | V |
| Place / remove piece | A / B | Click / right-click |
| Turn piece | LB, RB | Q, E or scroll |
| Raise / lower | D-pad | R, F |
| Test drop | X | Space |
| Undo / redo | L3 / R3 | Ctrl+Z / Ctrl+Y |

All rebindable.

---

## 6. Accessibility

- **Color:** every team also has a pattern and number. Nothing relies on color alone.
- **Hearing:** full captions, plus an on-screen icon for the cat and dog warnings.
- **Motion:** turn off camera shake, marble's-eye view and quick cuts separately.
- **Timing:** optional longer boost windows for solo and couch play.
- **Reading:** text size up to 150%.
- **One hand:** boosts, cameras and menus can sit on one side of the controller.

---

## 7. Sound

| Moment | Sound |
|---|---|
| Rolling | Changes with speed and surface. Glass on wood is the star |
| Collision | Real glass clinks, pitched by weight |
| Snap | Wooden click, or a plastic pop |
| Crowd | Small and warm, like friends in a room, not a stadium |
| Boost ready | Soft chime only you notice |
| Photo finish | Everything drops out except one rolling marble |

Record real marbles for this. It is cheap, it will sound better than a library, and it is a good trailer clip.
