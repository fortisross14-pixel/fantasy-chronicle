# Response to the gameplay and depth audit

What changed for each finding in the audit of commit `d383a14`, and how it was checked.

## P0 · Saving, Continue and campaign controls

| Finding | Change | Check |
|---|---|---|
| Actions just before a reload could roll back | Every player action is saved about a third of a second after it happens, paused or not. A pending save is written when the page is hidden or closed. | Browser: build while paused, reload at once, building present |
| A stale tab could overwrite a newer save | Each slot records which tab owns it and a revision number. The tab that opened a slot last owns it; an older tab stops saving and shows "Load the newer copy". | Engine and browser: second tab takes over, first tab refuses to write and shows the notice |
| Older saves | Saves from the previous version open with new fields filled in; their unknown save time sorts behind anything saved since. | Engine |
| Continue chose the longest clock | Continue picks the slot saved most recently, and names the slot, city, map and clock. | Browser: older 33-minute game loses to a newer 1-minute game |
| Township HUD clipped City, World, raid and speed | Gold, food, wood, stone and people stay in the bar; ore, iron, arms and lore move into a tappable ledger with rates and worker staffing. Navigation, raid timer and speed never shrink. | Browser at 1440, 1280, 1024 and 820 px in Township with every resource: all controls on screen, no sideways scroll |
| First visit did not prepare offline play | The build writes the full file list into the service worker, which stores the whole game when it installs. The title screen says "Ready to play offline" once that is done. | Browser: one visit, go offline, reload, title screen opens (90 files stored) |

## P1 · The first eight minutes

- **Scout report.** After the first new building, the advisor is replaced by a scout report: the nearest free town (guards, tribute, odds for the founding army), the nearest raider lair (savages, odds, how long the army will be away), the time to the next raid, and whether the city can hold it without the army.
- **Two plans.**
  - **Secure the town:** take it within 12 minutes for +150 gold and +100 food, on top of its tribute. Raids go on.
  - **Strike the lair:** the army really leaves; it marches for 40 seconds, fights, and takes 25 seconds to return, and raids hitting the city meanwhile face only the garrison and towers. Burning the lair stops raids for nine minutes, after which the savages return. You choose one of two relics.
- **Readable raids.** The next raid is decided in advance and shown with unit icons and counts on the world map, the goals panel and the raid prompt.

## P1 · Battles

- **Field aftermath.** Beating a nation's army in the field no longer shows a report and then a second prompt. A single screen shows:
  - soldiers still standing, out of how many
  - regiments left
  - whether the hero is wounded
  - guards on the walls
  - the gate
  - time until the nation raises a new army

  It ends with **Storm now** or **Fall back and recover**, and a line on what each costs.
- **Plain-language status** on every regiment card: Flanked!, Low morale, Battering gate, Blocked by gate, In the ford, Charging, Braced, Out of ammo, Routing.
- **Second siege approach.** Walled cities have a postern as well as the main gate: weaker (1,500 against 2,600), narrow, and covered by towers that deal 60% more missile damage to anyone near it. Tap near either gate to send troops at it; both gates have a meter.
- **River crossing.** Field battles at river towns (Ashford, Mirefen) have a river across the field with a stone bridge. Everywhere else the river is a ford: slower to cross, and troops in it defend worse. In a test, the bridge took 10 seconds and the ford 22.
- **Hold and flank drill.** Battle practice adds a three-regiment drill (spears, footmen, knights against three raider regiments), scored out of 100 on the win, troops kept and enemy regiments struck in the flank, with gold, silver and bronze. Practice armies can be any people.
- **Spell icons** replace the emoji on ability buttons.

## P1 · City layout and peoples

- **Local food chain.** A windmill grinds for up to three farms within 12 tiles, nearest first; a bakery serves milled farms within 12 tiles. While placing either, the farms it would serve light up green; selecting a mill, bakery or farm says what it serves or receives.
- **Worker priority.** Balanced, Food first or Industry first. When workers are short, the chosen kind of work is staffed first; three bars show staffing for food, industry and town.
- **Recruit capacity.** Each people shows how many regiments it supports now and when its homes are full.
- **Founding oaths.** Each people swears one of two oaths in the first age, which changes its opening:

| People | Oath one | Oath two |
|---|---|---|
| Humans | Granary: eat 15% less, Township costs a quarter less food | Road: watchtowers half price, taken towns keep two more militia |
| Elves | Swiftness: heroes +2 arcana, abilities recover a quarter faster | Grove: elves settle more readily, an elf regiment needs 18 elves |
| Orcs | Warband: orc regiments 30% cheaper, half again the upkeep | Iron: mines and smelters in the first age, workshops +15% |
| Dwarves | Deep: quarries and mines +25% | Shield: infantry defence +6 |
| Goblins | Plunder: battle gold doubled | Swarm: one more regiment |

## P2 · Campaign, heroes and diplomacy

- **Hero paths.** At level 3 each hero picks one of two paths that change an ability:

| Hero | Path one | Path two |
|---|---|---|
| Warlord | Rampage: faster Cleave | Banner Lord: wider, longer War Cry |
| Archmage | Far Sight: spells reach half again as far | Deep Frost: bigger Blizzard and Fireball |
| Paladin | Shepherd: wider Rally, steadier rallied troops | Bulwark: Mend also hardens troops |
| Ranger | Eagle Eye: longer, harder Arrow Storm | Trapper: longer, tighter Snare |

- **Relics.** Relics change an interaction rather than adding stats:

| Relic | Effect |
|---|---|
| Warden's Horn | Troops that break near the hero rally at once |
| Bonechain Charm | The hero is never wounded after a battle and heals while fighting |
| Standard of the Ford | Regiments near the hero cannot be flanked |
| Pathfinder Lantern | Armies march a third faster on the world map |

- **Allied passage.** Your armies may march through, stand in and refill in allied towns. The march card says "Allied passage".
- **Allies that act.** Your ally is kept strong enough to attack, and announces its target half a minute ahead: "will attack Greenhollow in about half a minute. March with them?"
- **Rival intent and habits.** Every rival move is announced about 30 seconds before it happens when it targets your towns or towns next to yours. Each nation has a habit, shown in Diplomacy:
  - **Ironfang Horde:** presses the weakest town it can reach.
  - **Silverleaf Concord:** takes free towns first and turns on you only when you outgrow it.
  - **Deepforge Hold:** demands a much bigger edge and strikes where your army is not.
- **One bonus objective per map,** with a named reward in legacy:

| Map | Bonus objective |
|---|---|
| The Red Marches | Ashford's Toll: hold Ashford before minute 15 |
| The Greenwood | Clear the Greenwood: burn the lair before the third raid |
| The High Passes | Unbroken Walls: never lose a raid |
| Three Crowns | Kingmaker: trade with one rival, break the other first |
| Sworn Allies | Shield of the Concord: win with your ally's capital standing |
| War of Four Banners | Wonder of the Age: raise the Monument |

  In Sworn Allies the game is lost if your ally falls.
- **Legacy.** The other two great peoples now open after your first win or after two full games of 15 minutes or more, so a new faction can be learned without first winning with another. The setup screen says this, and shows the win requirement and the bonus beside the hero choice.
- **World map.** The march card shows travel time, whether the target is a field battle then walls, a siege or a straight assault, and the tribute. Armies on an expedition appear at the lair.

## How it was checked

- **27 engine checks pass:** saves and migration, opening and expedition, relic and lair regrowth, mill reach, worker priority, oaths, allied passage, announcements, field-to-walls, postern, ford and drill score.
- **Browser checks pass:**
  - build-then-reload
  - stale tab
  - Continue order
  - the top bar at four widths
  - offline after one visit
  - the scout report

  There were no page errors.
- **Not done:**
  - a full campaign played by hand
  - real tablet gestures or frame rate
  - balance of the oaths, paths and relics, which is untested beyond the checks above
