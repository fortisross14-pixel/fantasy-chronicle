# Review: fun and navigation

Two reviews of the first pass, and what changed because of them.

1. **Against how the reference games were received** (Cities: Skylines 1 and 2, Total War: Warhammer 3, Warcraft 3, and tablet ports of Total War and Civilization VI).
2. **Against published skill sets** for game feel, game UX, onboarding, touch controls, accessibility, web performance and audio.

Caveat on sources: the reception research worked from search-result summaries of reviews, not the full articles (the review sites were not reachable from the build machine).

## 1. Lessons from the reference games

| What players said | Game | Our first pass | Now |
|---|---|---|---|
| One dominant puzzle makes the city too easy | Cities: Skylines | Only "put services near homes" | Roads add a second layout pressure; food and tax stay |
| Hidden safety nets remove consequences | Cities: Skylines 2 | None, but failures were quiet | No bail-outs: unpaid troops desert, starving people leave, and the advisor names the cause |
| Income swings were impossible to trace | Cities: Skylines 2 | Breakdown existed in one tab | Kept, plus the advisor flags losses and the HUD shows per-day change for every resource |
| "Explains how to build, not what to build" | Cities: Skylines 2 | No guidance at all | Eight guided goals with rewards, then a standing advisor with the single most useful next step |
| Overlays are the best diagnostic tool | Cities: Skylines 2 | None | Tap a race to colour its homes green-to-red by appeal; red plots mark buildings with no road |
| Road tools that remove tedium were praised | Cities: Skylines 2 | No roads | Tap or drag across plots to lay road |
| Best tutorial was a guided campaign, not text | Warhammer 3 | None | Goals teach one action at a time inside the real game; skippable and replayable |
| Attacking in sieges is frustrating | Warhammer 3 | Walls were only a stat bonus | Real wall with one gate to break; clear on-screen objective; no rebuilding towers |
| Late game is decided long before it ends | Total War | Had to take every capital | Win at 9 of 14 cities; rivals close ranks and declare war more readily once you hold 5 |
| Auto-resolve must be predictable | Total War | Odds shown as one word | The battle prompt says what auto-resolve would probably do |
| Heroes were Warcraft 3's best idea | Warcraft 3 | Present | Kept. Not yet: neutral camps to fight between sieges |
| Upkeep as a punishment was never loved | Warcraft 3 | Upkeep per regiment | Kept for now; see open points |
| Buttons that move between screens | Warhammer 3 | Mostly consistent | Speed, menu and camera buttons sit in the same place on every screen |
| Dense UI that scales poorly | Warhammer 3 | Fixed text size | Text size setting with three steps |
| Touch ports work when one gesture means one thing | Total War and Civ on iPad | Tap to select, tap to order | Kept; every pinch or twist now also has a button |

## 2. Audit against published skill sets

Thirteen public skills were downloaded and distilled into a checklist (sources below). They were treated as reference material only: nothing in them was run or installed.

### Fixed in this pass

- **Sound**: there was none. Now procedural music that changes between menu, world, city and battle; effects for every button, build, order, volley, spell, rout, victory and defeat; music ducks under big moments; repeated sounds vary in pitch; audio starts only after the first tap.
- **Feedback**: every state-changing action now answers with sound; success and failure sound different; battle impacts add screen shake that builds and decays rather than snapping.
- **Onboarding**: the first meaningful action is one tap after "Begin the campaign"; the current goal is always on screen; the tutorial can be hidden and replayed.
- **Navigation**: zoom and rotate buttons on the map, city and battle; a visible "Paused" marker; pause and settings reachable from every screen.
- **Accessibility**: page zoom is no longer blocked; text size option; shake toggle; reduced-motion preference respected; visible keyboard focus; destructive actions (disband, delete save, declare war, withdraw) ask first; settings persist.
- **Performance**: the game and its audio stop while the tab is hidden; a per-frame allocation in the battle loop was removed.

### Checked and already fine

Tap targets of at least 44 px; no hover-only actions; pointer events with cancel handling; pixel ratio capped at 2; soldiers, trees and missiles instanced; scenery merged; materials shared; overscroll disabled; primary actions in the lower part of the screen.

### Known gaps, not fixed

- Banners and health bars are separate objects, so a 26-regiment battle makes roughly 150 draw calls. The checklist suggests about 100 as a starting budget for phones; tablets should cope, but it has not been measured on one.
- Long-press tooltips are missing. Descriptions are shown on the cards instead.
- Numbers in the HUD jump rather than count up.
- Some state is carried by colour plus a word, never colour alone, but icons still rely on their labels.
- Sound is synthesised, not recorded, so it is functional rather than rich.

## Sources

Reception: Kotaku, Stevivor, Gaming Trend, Game Rant and Shacknews on Cities: Skylines; GamesRadar, Inverse, TheSixthAxis, PCGamesN, TechRadar and Paradox dev diaries on Cities: Skylines 2; GameSpot, PC Gamer, The Escapist, Prima Games, TechRadar, Checkpoint and GGRecon on Total War: Warhammer 3; PC Gamer, PCGamesN and Vice on Warcraft 3; Feral Interactive, TouchArcade and Macworld on the tablet ports.

Skill sets: `rondorkerin/gamestack` (game feel, UI/UX), `SummerEngine/summer` (game feel), `Stanestane/game-design-skills-bundle` (first-session audit, non-commercial licence), `jammyfu/open-game-skills` (tutorial design), `MRCalderon3D/everything-game-dev-code` (onboarding), `rbergman/dark-matter-marketplace` (touch controls), `mgifford/accessibility-skills` (touch and pointer), `alton47/threejs-skills` (three.js performance), `Playgama/gamedev-skills` (web game performance), `diegosouzapw/awesome-omni-skills` (game audio, web games), `anthropics/skills` (frontend design).
