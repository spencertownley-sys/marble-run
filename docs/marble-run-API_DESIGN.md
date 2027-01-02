# Marble Run: API and Data Design

**Version:** 1.0
**Date:** December 31, 2026

**V1 has no server of its own.** Steam handles sharing, scores, lobbies and cloud saves. This document covers three things: the file formats, the interface between the game and Steam, and the web API you would add in V2 for mobile and browser.

---

## 1. Track file

Plain JSON, saved as `<name>.mrtrack`. Units are real-world centimeters and degrees. The game applies the 10x scale when it loads. This example is shortened; a real track has more pieces.

```json
{
  "format": 1,
  "id": "3b0f6c1e-5a55-4a2e-9d0c-6f5f1c6f2a10",
  "version": 4,
  "name": "Stairs to the Kitchen",
  "author": { "steamId": "0", "displayName": "Spencer" },
  "place": "house",
  "placeOptions": { "timeOfDay": "morning", "surprises": true },
  "pieces": [
    { "uid": 1, "type": "start_gate", "material": "wood", "pos": [0, 0, 120], "rot": [0, 0, 0] },
    { "uid": 2, "type": "ramp", "material": "wood", "pos": [20, 0, 116], "rot": [0, 0, 0], "from": 1 },
    { "uid": 3, "type": "swirl_funnel", "material": "plastic_red", "pos": [45, 0, 100], "rot": [0, 90, 0], "from": 2 },
    { "uid": 4, "type": "flex", "material": "wood", "from": 3, "to": 5 },
    { "uid": 5, "type": "finish_line", "material": "wood", "pos": [80, 30, 60], "rot": [0, 90, 0] }
  ],
  "customPieces": [],
  "cameras": [
    { "uid": 1, "kind": "trackside", "pos": [50, -30, 110], "lookAtPiece": 3 }
  ],
  "test": {
    "contentHash": "sha256:...",
    "runs": 20,
    "finishRate": 0.98,
    "typicalSeconds": 34.2,
    "leadChanges": 4.1,
    "complexity": 41,
    "tier": "tricky"
  }
}
```

### Free-built tracks
`"build": "free"` opens the track in Free build. `loose` lists runs of pieces that aren't joined to the track yet, each run an array in the same form as `pieces`. A race ignores both fields. Limits count `pieces` and `loose` together.

### Rules
| Rule | Limit |
|---|---|
| File size | 1 MB |
| Pieces | 2 to 300, exactly one start gate and at least one finish line |
| Position | Within 30 m of the start on each axis, so a track fits the 60 m recording range |
| Unknown piece type | Refuse to load, and name the missing piece |
| Unknown extra field | Ignore and keep it when saving |
| Newer `format` than the game knows | Refuse, and ask the player to update |

`contentHash` covers `place`, `pieces` and `customPieces` in a fixed order. Changing the name or cameras doesn't change it, so scores and ghosts survive cosmetic edits.

### Custom piece
```json
{
  "id": "c1",
  "name": "Lazy bend",
  "profile": "channel",
  "width": 2.4,
  "wallHeight": 1.0,
  "path": [
    { "pos": [0, 0, 0], "bank": 0 },
    { "pos": [10, 4, -2], "bank": 12 },
    { "pos": [18, 12, -4], "bank": 0 }
  ],
  "material": "wood"
}
```
`profile` is `channel`, `rail`, `tube` or `flat`. Between 2 and 32 path points. The inside curve radius must be at least 2.5 cm.

---

## 2. Race recording

Binary, saved as `.mrrace`, compressed.

| Block | Contents |
|---|---|
| Header | Magic `MRRC`, format, game version, track hash, race seed, racer count |
| Racers | Name, team, build (4 numbers), boosts, look |
| Frames | 30 a second. Each marble: 3 × 16-bit position, 32-bit packed rotation |
| Finish detail | Last 2 seconds at 240 a second |
| Events | Time, type, racer, extra value |
| Results | Order, time in thousandths, status |

**Event types:** `drop`, `boost_used`, `boost_wasted`, `hit`, `lead_change`, `checkpoint`, `stuck`, `reset`, `out`, `surprise_warning`, `surprise`, `finish`, `dead_heat`.

The announcer, replays, director and unlocks all read this one list.

---

## 3. Tuning files

Kept in `/data` and imported into Unreal. Changing any of them triggers the fairness tests.

| File | Contents |
|---|---|
| `stats.json` | What each stat level means physically |
| `marbles.json` | Every marble's build and look |
| `boosts.json` | Strength, length, conditions |
| `surfaces.json` | Friction and rolling multipliers |
| `pieces.json` | Piece list, connectors, unlock level |
| `obstacles.json` | Cycle times, forces |
| `teams.json` | Computer teams and habits |
| `announcer.csv` | Line text, audio file, event, conditions, priority |
| `unlocks.json` | Milestones and rewards |

---

## 4. Online interface

The game only ever talks to this. V1 has a Steam version and an offline version for testing.

```cpp
class IMROnline
{
public:
    // Tracks
    virtual void PublishTrack(const FMRTrack& Track, EMRVisibility Visibility, FOnPublished Done) = 0;
    virtual void UnpublishTrack(FMRRemoteId Id, FOnDone Done) = 0;
    virtual void BrowseTracks(const FMRTrackQuery& Query, int32 Page, FOnTrackList Done) = 0;
    virtual void DownloadTrack(FMRRemoteId Id, FOnTrack Done) = 0;
    virtual void VoteTrack(FMRRemoteId Id, bool bUp, FOnDone Done) = 0;
    virtual void ReportTrack(FMRRemoteId Id, const FString& Reason, FOnDone Done) = 0;

    // Daily Track
    virtual void GetDaily(FOnDaily Done) = 0;
    virtual void SubmitDaily(const FMRDailyResult& Result, const FMRRecording& Proof, FOnDone Done) = 0;
    virtual void GetDailyScores(EMRScope Scope, int32 Start, int32 Count, FOnScores Done) = 0;

    // Races
    virtual void CreateLobby(EMRLobbyType Type, FOnLobby Done) = 0;
    virtual void JoinLobby(FMRLobbyId Id, FOnLobby Done) = 0;
    virtual void FindOpenRace(FOnLobby Done) = 0;
    virtual void LeaveLobby() = 0;
};
```

Every call returns through a callback with either a result or an `FMRError` (`Offline`, `NotFound`, `Refused`, `TooLarge`, `Outdated`, `RateLimited`, `Unknown`) and a message safe to show players.

### 4.1 Steam version

| Need | Steam feature |
|---|---|
| Publish, browse, vote, report tracks | Workshop (`ISteamUGC`) |
| Private, friends-only, public | Workshop visibility setting |
| Daily scores | Leaderboards (`ISteamUserStats`), one per day: `daily_2027_03_14` |
| Proof recordings | Recording attached to the leaderboard entry |
| Lobbies | `ISteamMatchmaking` |
| Race traffic | `ISteamNetworkingSockets` through Steam's relay |
| Saves | Steam Cloud |
| Cosmetic packs, if ever sold | DLC |

### 4.2 Private until published
1. Drafts are files on the player's machine, backed up by Steam Cloud. **Nothing is sent to the Workshop.**
2. Publish runs 20 test races. At least 95% of marbles must finish, with a typical time of 15 to 90 seconds.
3. The player picks **Friends only** or **Public**, and sees exactly what will be shared.
4. The upload happens. Unpublish removes it from browsing. Copies people already downloaded stay with them, and the confirm message says so.

### 4.3 Daily Track without a server
1. You publish one Workshop item called the **Daily Schedule**: a list of dates, track IDs and content hashes.
2. The game reads it and finds today's date in UTC.
3. Each of the three scored seeds is calculated from the date and attempt number, so everyone gets the same ones.
4. If the schedule runs out or can't be read, the game rotates through the built-in tracks by date.

```json
{
  "format": 1,
  "days": [
    { "date": "2027-03-14", "track": "workshop:0000000000", "contentHash": "sha256:..." }
  ]
}
```

**Attempts:** the game limits players to three. A determined cheater could reset that. The recording lets you check the top scores and remove fakes. That is enough for a small community.

---

## 5. Race messages

| Message | Direction | Delivery | Contents |
|---|---|---|---|
| `Hello` | Player to host | Guaranteed | Game version, marble, boosts, look |
| `Setup` | Host to all | Guaranteed | Track, racers, gate order. **Not the race seed** |
| `Go` | Host to all | Guaranteed | Start time |
| `Frame` | Host to all | Best effort, 30 a second | Marble positions |
| `BoostRequest` | Player to host | Guaranteed | Slot, local time |
| `BoostResult` | Host to all | Guaranteed | Who, which, accepted or not |
| `Event` | Host to all | Guaranteed | Entries from the event list |
| `Results` | Host to all | Guaranteed | Order, times, recording |

The seed stays with the host until the race ends, so nobody can look ahead at obstacle timing.

---

## 6. V2 web API (only for mobile and browser)

Not needed for V1. This keeps today's decisions compatible with it.

- **Base:** `https://api.<domain>/v1`
- **Login:** platform sign-in exchanged for a short-lived token
- **Format:** JSON, except recordings

| Method | Path | Does |
|---|---|---|
| `POST` | `/auth/exchange` | Swap a platform login for a token |
| `GET` | `/tracks?place=&tier=&sort=&page=` | Browse |
| `POST` | `/tracks` | Publish |
| `GET` | `/tracks/{id}` | Download |
| `DELETE` | `/tracks/{id}` | Unpublish your own |
| `POST` | `/tracks/{id}/vote` | Like or unlike |
| `POST` | `/tracks/{id}/report` | Report |
| `GET` | `/daily` | Today's track and seeds |
| `POST` | `/daily/scores` | Submit time and recording |
| `GET` | `/daily/{date}/scores?scope=` | Leaderboard |

**Errors**
```json
{ "error": { "code": "TRACK_NOT_FINISHABLE", "message": "Only 61% of marbles finished. It needs 95%." } }
```

| HTTP | Codes |
|---|---|
| 400 | `INVALID_TRACK`, `TRACK_NOT_FINISHABLE` |
| 401 | `SIGN_IN_REQUIRED` |
| 403 | `NOT_YOURS` |
| 404 | `NOT_FOUND` |
| 409 | `NO_ATTEMPTS_LEFT` |
| 413 | `TOO_LARGE` |
| 429 | `SLOW_DOWN` |

**Limits:** 60 reads a minute, 10 publishes a day, 3 scored attempts a day.
