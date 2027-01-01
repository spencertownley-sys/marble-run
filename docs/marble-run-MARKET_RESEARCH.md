# Marble Run: Market Research

**Date:** December 31, 2026
**Status:** Draft 1
**Used by:** PRD, Game Design, Launch Checklist

## 1. The short answer

- **Some sales are likely. Meaningful income is a long shot.** Build it because you want to play it.
- **The genre is small and steady, not dead.** The most-played title holds about 167 players at a time, up from 126 in October 2024.
- **The realistic range for a polished, promoted release is about $10K to $50K.** With no marketing, plan on under $2K.
- **The opening is presentation.** I found no marble builder that sells itself on a live sports-broadcast feel with a race you can influence.
- **The closest rival is new.** Cozy Marbles launched in August 2026 and already has a Jelle's Marble Runs tie-in.

> ⚠️ Steam doesn't publish sales. Every copy and revenue figure below is a third-party estimate, and different trackers often disagree by 2x or more.

## 2. Existing games

### Games where you build tracks or watch races

| Game | Released | Price | Reviews | Est. copies or downloads | Est. revenue |
|---|---|---|---|---|---|
| Marble World | Early Access May 2021, full Sept 2022 | $19.99 | [1,366, 90% positive](https://gaugedb.com/app/1491340/marble-world) | [28K](https://raijin.gg/app/1491340/Marble_World) to [39K](https://app.sensortower.com/vgi/game/marble-world) copies | $369K to $468K |
| Cozy Marbles | Aug 20, 2026 | $9.99 | [179, 96% positive](https://gaugedb.com/app/2836460/cozy-marbles) | [3K to 14K copies](https://markan.games/companies/77037-pixel-pea-games/) | $10K to $48K net |
| Marbles on Stream | Nov 2019 | Free, in-app purchases | [About 2.8K, 73% positive](https://raijin.gg/app/1170970/Marbles_on_Stream) | [About 1.1M downloads](https://gamalytic.com/game/1170970) | About $1.8M |
| Go Marbles! | Nov 2024 | $19.99 | [0](https://steamstatistics.com/games/go-marbles) | Not found | Not found |
| Marble Run (PS Games) | Oct 2017 | Not checked | [32, Mixed](https://store.steampowered.com/app/726720) | Not found | Not found |

### Games where you steer the marble

| Game | Released | Price | Reviews | Est. revenue |
|---|---|---|---|---|
| Marble It Up! Ultra | Nov 2018 | $29.99 | [1,146, 93% positive](https://steamstatistics.com/games/marble-it-up-ultra) | [About $600K](https://games-stats.com/steam/game/marble-it-up/) |
| Marble Champions | July 2025 | $14.99 | [11, 64% positive](https://gaugedb.com/app/2715940/marble-champions) | Not found |

### Mobile

| Game | Downloads | Note |
|---|---|---|
| Simple Marble Race | [2.9M](https://chrome-stats.com/d/bouncymarble.simplemarblerace) | Android, rated 3.5 |
| Marble Race Country | [1.6M](https://www.appbrain.com/app/marble-race-country/com.bro.marble.race) | About 500 a day; doubles as a random name picker |
| Marble Race Ultimate | [1M+](https://www.appbrain.com/app/marble-race-ultimate/com.Bluza.MarbleRaceUltimate) | About 110 a day |

I found no revenue figures for the mobile games.

### Browser

[Marbula One](https://marbulaone.com/), the official Jelle's Marble Runs racing game, went live in December 2026. It is free in the browser, has 32 teams and runs a season finale every Sunday.

## 3. Paid subscriptions

I found **no published paid-subscriber count** for any marble game. What I found is pricing:

| Product | Paid model |
|---|---|
| Marbles on Stream | Seasonal track-builder pass. One [2019 player review](https://steamcommunity.com/profiles/76561198015802976/recommended/1170970/) put it at $21 a season, so treat that as dated |
| [Streamarble](https://streamarble.com/) | $10 a month or $99 a year for larger races and branding |
| [CommunityGames](https://www.communitygames.io/vs/marbles-on-stream) | $9 a month or $90 a year for a bundle of stream games |

All three sell to streamers, who have a business reason to pay. None shows that ordinary players will subscribe to a marble game.

## 4. Is the genre past its peak?

Past its peak, yes. Fading, no.

- [Marbles on Stream](https://steamcharts.com/app/1170970) averaged 167 players over the last 30 days, against 126 in October 2024. Trackers disagree on its all-time peak (584 in one, 1,202 in another).
- [Jelle's Marble Runs](https://vidiq.com/youtube-stats/channel/@jellesmarbleruns/) had 1.52M subscribers and about 3.1M views in November 2026.
- Even good builders have tiny live crowds. Cozy Marbles recently peaked at 18 players in 24 hours, and Marble World's latest count was 19.

**What this means for the design:** live matchmaking with strangers will often find nobody. Computer teams must fill empty slots, and ghost races and the Daily Track matter more than live lobbies because they work with no one else online.

## 5. Odds of making sales

**The wider market is crowded.** [Steam had 26,128 new games](https://steamscore.io/steam-industry-report/2026) from January 1 to December 14, 2026, up 31%. About 59% have fewer than 10 reviews. One analysis puts the [median 2026 release](https://beacondigitalpr.com/indie-game-statistics-2026) at $1,728 through September 1.

| Outcome | What it looks like | My estimate of the odds |
|---|---|---|
| At least one sale to a stranger | Almost any finished release | Very likely |
| Under $2K lifetime | Little or no promotion | Most likely without marketing |
| $10K to $50K | Polished, strong trailer, demo, creators covering it | Possible, maybe 1 in 6 |
| $300K+ | Marble World territory | Unlikely, a few percent at best |

> ⚠️ Those odds are my judgment from the comparisons above, not a published statistic.

### Freemium compared with a one-time price

You lean freemium. The math is hard at this genre's size:

- One $9.99 sale leaves about **$6.99** after Steam's 30% cut.
- If 3% of free players spend $5, each download is worth about **$0.11**.
- So it takes roughly **67 free downloads to match one paid sale.**

> ⚠️ The 3% and $5 figures are assumptions. The math also ignores refunds, taxes and discounts.

**Suggestion:** a free demo plus a low one-time price, with optional cosmetic packs. It keeps the free front door without needing hundreds of thousands of players. This stays open in the PRD because you said money isn't a concern yet.

### Costs

| Item | Cost |
|---|---|
| Steam listing | [$100 per game](https://partner.steamgames.com/doc/gettingstarted/appfee), returned after $1,000 in adjusted gross revenue |
| Unreal Engine | [5% royalty only above $1M](https://www.unrealengine.com/release) lifetime gross revenue |
| Cloud PC, if needed | [Shadow PC Pro](https://dbotmaker.io/review/shadow-pc) was $44.99 to $59.99 a month in November 2026 |

## 6. What other games do well

| Strength | Where | In Marble Run? |
|---|---|---|
| Marbles that feel right, with satisfying clinks | [Marble World](https://steamcommunity.com/app/1491340/positivereviews/?browsefilter=toprated) | **Must have** |
| Huge range of marbles, tracks and decoration | Marble World | Yes, grown over time |
| Sharing tracks with other players | Marble World, Cozy Marbles | **Must have** |
| Several start and finish lines, laps, checkpoints | [Cozy Marbles](https://store.steampowered.com/app/2836460/Cozy_Marbles/) | Checkpoints in V1, laps later |
| Wood, metal and plastic versions of parts | Cozy Marbles | Yes, wood and colored plastic first |
| Viewers join from chat by typing a command | Marbles on Stream | Later. Strong idea if you ever stream it |
| Teams people root for, seasons, commentary | Jelle's Marble Runs | **Core of this game**, with original teams |
| Practical use as a name picker | Marble Race Country | Cheap extra: let players type names on marbles |

## 7. What other games do badly

| Weakness | Where | What we do instead |
|---|---|---|
| Building feels clunky, pieces don't snap to fit | [Marble World](https://steamcommunity.com/app/1491340/negativereviews/?browsefilter=toprated) | Magnetic snapping plus a flex piece that bridges gaps |
| Hand-built loops are hard to get right | Marble World | Loop piece that shows the drop height it needs |
| Camera clips into walls while following a marble | Marble World | Camera director with a line-of-sight check |
| No marble's-eye view | Marble World players asked for one | Marble cam in V1 |
| No ready-made tracks at launch | Marble World | At least 12 built-in tracks |
| Snapping fails when pieces sit at different heights | [Cozy Marbles](https://steamcommunity.com/app/2836460/negativereviews/?browsefilter=toprated) | Flex piece handles height gaps |
| No momentum guide, no testing from a checkpoint | Cozy Marbles | Speed line on the track, test from any piece |
| Unlocks that force tedious tasks | Cozy Marbles | Unlocks come from racing and building, plus an "everything unlocked" switch |
| Builder parts behind a paid season pass | Marbles on Stream | Track pieces are never sold |
| Forced third-party login | Marbles on Stream | No account beyond Steam |

## 8. The AI art warning

This happened this week. Marbles on Stream added an AI disclosure to its Steam page in late December 2026, covering seasonal art, loading screens and promo images. [Streamers boycotted it](https://www.dexerto.com/uncategorized/marbles-on-stream-review-bombed-as-streamers-quit-over-ai-disclosure-3439510/) and its [recent rating fell to 11% positive](https://www.newsy-today.com/developers-refuse-remove-marbles-stream-11-steam-rating-drop/). Meanwhile the developer of Cozy Marbles, your closest rival, is advertising its latest update as [handmade without AI](https://x.com/Jellesmarbles).

Steam requires [disclosure of AI-made content that players see or hear](https://ai-game.dev/blog/steam-ai-generated-content-disclosure). AI coding help is not the focus of that rule.

**For this game:** AI art is fine for a private build. If you sell it, this exact audience has just shown it will punish AI art and AI voices. Decide before making final assets, because replacing them later is expensive.

## 9. What would make this one different

1. **Broadcast first.** Several live camera windows, replays, a photo finish and an announcer.
2. **You matter during the race.** State-based boosts with no correct second to press them.
3. **Living places.** A house with morning light, a cat and a dog, instead of static backdrops.
4. **Provably fair marbles.** Balance is tested by simulation, and the results can be shown to players.
5. **Your track gets a season.** A course you built can host a league round with teams and standings.

## 10. The name

"Marble Run" is a fine working title but a poor release title. A [Steam game with that exact name](https://store.steampowered.com/app/726720) already exists, and it is the generic term for the toy, so searches will bury you.

Alternatives to consider (not checked for availability): *Roll Call*, *Last Marble Home*, *Photo Finish*, *Tabletop Grand Prix*.

## 11. How this was researched

Web search and store pages, read December 31, 2026. Some store and review pages were stored copies from up to 11 weeks earlier. Review themes come from the 10 or so reviews visible on each page, so they show patterns, not a full count.
