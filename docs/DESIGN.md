# Citadels & Legions — design of the city-first game

One game is one map: about **40–50 minutes at normal speed, 20–30 at fast**. You grow one city through four ages, hold off savage raids that arrive on a timer, and conquer the map by battle and siege. Between games a lasting **legacy** grows: new peoples, maps, buildings, units and heroes.

## The shape of a game

| Minutes | Age | What you are doing |
|---|---|---|
| 0–8 | **Settlement** | Homes, wood, food, stone. First raid arrives around minute 7. |
| 8–20 | **Township** | Mills, mines, smelter, forge, market, temple. Archers. Walls. |
| 20–33 | **Kingdom** | Cavalry, war-beasts, runed gear, banks, mage tower. Expansion. |
| 33–45 | **Empire** | Citadel, academy, grand temple, the Great Monument. |

Two speeds (normal, fast) plus pause. The game saves itself into one of three slots.

## The city grid

The city is a 44 × 32 grid of small tiles. Buildings take up real room:

| Size | Tiles | Examples |
|---|---|---|
| Road | 1 × 1 | Drag to lay. A building works only beside a road that reaches the gate. |
| Small | 3 × 3 | Well, Watchtower |
| Home | 4 × 4 | Cottage, Treehouse, Stone Lodge, Longhouse, Burrow |
| Workshop | 5 × 5, 5 × 6 | Hunter's Lodge, Windmill, Bakery, Smelter |
| Yard | 6 × 6, 6 × 8 | Lumber Camp, Quarry, Mine, Forge, Tavern, Library, Farm |
| Hall | 8 × 6, 8 × 8, 8 × 10 | Barracks, Archery Range, Market, Stables, Temple, Town Hall |
| Great work | 10 × 10, 10 × 12 | Citadel, Great Monument, Grand Temple |

Tap once to see where a building will stand (green or red, with its reach), tap again to build.

## Resources and chains

| Chain | Steps |
|---|---|
| Wood | Lumber Camp → wood |
| Stone | Quarry → stone |
| Food | Hunter's Lodge → food · Farm → food, **doubled** by a Windmill (one mill serves three farms), **+50% again** by a Bakery |
| Iron and arms | Mine → ore → Smelter → iron → Forge → arms |
| Gold | Taxes, Tavern, Market, Counting House, trade pacts, tribute |
| Lore | Library, Mage Tower, Academy → pays for research |

**Workers.** Six in ten of your people work. Every workshop needs staff; with too few workers everything slows, so homes come before industry.

**Tribute.** A captured city is not rebuilt by hand. It sends a fixed tribute every minute (wood from forest towns, stone and ore from mountain holds, gold from ports).

## Buildings by age (36 with roads)

| Age | Homes and food | Industry | Town | Military |
|---|---|---|---|---|
| Settlement | Five race homes, Hunter's Lodge, Farm | Lumber Camp, Quarry | Town Hall, Well, Tavern, Moon Grove, Fighting Pit | Watchtower, Barracks |
| Township | Windmill | Mine, Smelter, Forge | Market, Temple, Library | Gatehouse & Walls, Archery Range |
| Kingdom | Bakery | — | Counting House, Mage Tower | Stables, Runesmith, War Pens |
| Empire | — | — | Academy, Grand Temple, Great Monument | Citadel |

## Research (25, Age-of-Empires style)

Research happens in buildings, one at a time, and costs resources and seconds.

- **Town Hall:** the three age advances, Timber Homes and Stone Homes (bigger homes), Wheelbarrows (workers do more).
- **Economy:** Two-man Saws, Heavy Plough, Masonry, Deep Shafts, Great Bellows, Coinage, Scribes.
- **War:** Drill, Conscription and Grand Strategy (more regiments), Fletching, Barding, Steel-making and Rune-craft (gear tiers), Battle Blessings, High Sorcery, Beast-taming, Siegecraft, Royal Guard.

## Peoples

You found the city as one people; the others move in if you build their homes and what they like nearby. Each brings a perk that scales with their share of the population, and their own troops.

| People | Perk | Troops |
|---|---|---|
| Humans | Farms and hunters yield more | Footmen, Spearmen, Knights, Paladins |
| Elves | More lore, faster research | Bladedancers, Rangers, Treants |
| Dwarves | Quarries, mines and smelters yield more | Ironbreakers, Thunderers, Rune Golems |
| Orcs | Troops cheaper to raise and feed | Brutes, Wolf Riders, Trolls |
| Goblins | Markets and trade bring more gold | Rabble, Slingers, Great Wargs |

## Armies: fewer, bigger choices

- Regiments are **30–40 soldiers** (cavalry 20, swarms 60, war-beasts 8).
- You may keep **4 / 6 / 8 / 10** regiments by age, plus 2 each from Conscription, Grand Strategy and the Citadel.
- Each regiment of a people needs **25 of that people** living in the city.
- War-beasts (Trolls, Treants, Rune Golems) are eight huge creatures that need the War Pens and Beast-taming.
- Gear tiers are bought per regiment with **arms**, once the research is done.

## Raiders (the Factorio rule)

- One to three **lairs** sit near your city, depending on the map. A raid sets out on a timer shown in the top bar: first at about minute 7, then every 4½–5 minutes, a little sooner each time.
- Each raid is bigger and draws on nastier troops: rabble and slingers first, then brutes, wolf riders and finally trolls with a chieftain.
- You defend with your garrison, any army at home, **tower archers** from each Watchtower, and your **walls** once built.
- A lost raid costs three tenths of your gold, food and wood and some people. It never ends the game.
- March out and **burn a lair** to stop its raids; lairs grow stronger the longer they stand.

Raid size by number: 2, 3, 4, 4, 5, 6, 6, 7 regiments for raids one to eight, against your limit of 4 / 6 / 8 / 10. Keeping pace with the ages keeps you ahead of the raids.

## Other nations

Up to three nations share the map. Outside team games you can trade, ally, demand tribute or buy a truce, but to win you must break them in the end. A nation that takes your capital ends the game.

## A game: conquest of a map

Every game is one map. You win by **breaking every rival nation** on it (taking all their towns). The free towns in between are optional: each one you take pays tribute, and holding every town on the map earns a bonus.

| Map | Kind | Towns | Opens at |
|---|---|---|---|
| The Red Marches | 1 v 1 against the Ironfang Horde | 6 | start |
| The Greenwood | 1 v 1 against the Silverleaf Concord | 6 | start |
| The High Passes | 1 v 1 against Deepforge Hold | 6 | start |
| Three Crowns | 3, all against all | 11 | 2 wins |
| Sworn Allies | 2 v 2, the Concord fights beside you | 14 | 4 wins |
| War of Four Banners | 4, all against all | 14 | 6 wins |

**Assaults come in two stages.** If a nation's army is standing in the town you attack, it meets you in the field first. Beat it and the army is gone for about five minutes, but the guards still hold the walls. You then choose: storm the walls at once with what you have left, or fall back and recover.

**Recovering.** Regiments resting in a town you hold refill their ranks by themselves: about a hundred seconds from nearly empty at home, twice that in a tributary. A regiment that is wiped out is gone.

**Allies** (2 v 2) cannot be attacked, never turn on you, and attack your enemies on their own. In a team war there are no truces.

## The legacy: what you keep between games

Finishing a game, won or lost, earns **legacy** for the people you played. Wins are worth far more; bigger maps multiply it; finishing under the map's time and holding every town add bonuses.

**Peoples.** You begin with one of the three great peoples (humans, elves, orcs). Your first win opens the other two. Dwarves open at 3 wins, goblins at 5.

**Each people levels up on its own (1–10):**

| Level | Unlock |
|---|---|
| 2 | First special building |
| 3 | First special unit |
| 4 | Second hero |
| 5 | Rare heroes |
| 6 | Second special building |
| 7 | Elite unit |
| 8 | Third hero |
| 9 | Epic heroes |
| 10 | Legendary heroes |

| People | Special buildings (2, 6) | Special units (3, 7) |
|---|---|---|
| Humans | Granary (eat a fifth less) · Guildhall (workshops +15%) | Paladins · Royal Halberdiers |
| Elves | Elder Tree (lore, draws elves) · Moonwell (recover twice as fast) | Treants · Star Archers |
| Orcs | War Drums (+1 regiment) · Blood Arena (veteran recruits) | Trolls · Blackguard |
| Dwarves | Deep Vault (+30% stone and ore) · Great Forge (faster arms, cheaper gear) | Rune Golems · Hammerers |
| Goblins | Scrap Yard (free wood and iron) · Black Market (gold, cheaper troops) | Great Wargs · Fire-pot Throwers |

**Heroes.** Rarity raises a hero's three stats (Rare +2, Epic +4, Legendary +7). Your starting hero is the best rarity your people has unlocked; hired heroes roll among the unlocked rarities.

A win on a 1 v 1 map is worth roughly 200–300 legacy, so a people reaches level 2 after its first win, about level 5 after four, and level 10 after roughly fourteen.

## Balance numbers

Rates are per minute at full staffing.

| | |
|---|---|
| Start | 400 wood, 280 food, 150 gold, 80 stone; three homes, a Town Hall, two regiments and militia |
| Homes | 10–16 people each; +50% with Timber Homes, +100% with Stone Homes |
| Lumber Camp / Quarry / Mine | 18 wood / 13 stone / 12 ore |
| Farm | 9 food, 18 milled, 27 baked |
| Smelter / Forge | 12 ore → 12 iron / 8 iron → 8 arms |
| People eat | about 6.5 food per 100 people; each regiment eats 2 |
| Tax | about 15 gold per 100 people at fair tax |
| Age costs | Township 350 food + 300 wood (60 people) · Kingdom 500 food, 400 wood, 300 stone, 250 gold (140 people) · Empire 900 food, 600 stone, 300 iron, 600 gold (250 people) |

**How this was checked.** A simple automated player was run through several missions to catch dead ends and crashes; it finishes the first mission in about 14 minutes. It plays badly, so the later-game pacing still needs a human to judge. Every map was also run for twenty minutes with an idle player, and a full conquest of the first map was forced through to confirm the two-stage assault, the win and the legacy award.

## Provinces

The world map is split into provinces. Each town owns one, and so does each stretch of land between the towns. Every place owns the ground nearest to it, out to about 330 map units. Provinces that share a border touch, and armies move from one province to a bordering one. There are no roads.

- **Your capital** is one province: entering it opens the city.
- **Towns** are provinces taken in battle. They pay tribute.
- **Land provinces** each hold two kinds of resource, drawn as icons on the map: woodland, stone hills, ore seam, fields or crossroads.
- **Crossing.** Armies may march across empty, unclaimed land without stopping or claiming it. Rivals claim land by making it the goal of a march.

### Settling a province

- **Claiming.** Tap a free province that borders yours and send 4 settlers (50 wood, 20 gold; the city needs at least 24 people). They walk there, 8 seconds or more. A province held by wild folk or a rival must be taken with an army first.
- **Entering.** **Enter the province** opens its clearing. What grows at the edge matches its resources: trees, rock, ore or wheat. **Back to the map** leaves it.
- **Building.** Lay out the outpost hall first. After that, you choose:
  - houses (up to 4, or 6 from the Kingdom age)
  - up to 2 of each gatherer the province has: woodcutter, quarry, mine, farmstead or trading post
  - a palisade
  - up to 2 watchtowers

  The settlers build one thing at a time, in the order you laid it out. Four villagers build at the normal pace. Woodcutters, quarries and mines stand at the edge, by the trees or rock.
- **Working.** Once the hall stands, villagers move in up to 4 plus 6 a house. Villagers who are building do not gather, and a gatherer needs 6 to work at full pace. Output a minute per gatherer: wood 16, food 14, gold 12, stone 11, ore 10.
- **Suburbs.** Villagers who have no work pay 0.25 gold a minute each. A province of houses alone is a suburb.
- **Supply.** A province's output reaches the capital only while an unbroken chain of your own provinces links it home.
- **Upkeep.** 1 gold a minute per building, the hall excepted.

### Defence

- **Exposure.** Each province is rated Safe, Guarded or Exposed: the strongest hostile army within two borders, and raiders when a raid is under three minutes away, against its defenders.
- **Raiders** prefer a province they can beat over the city. An undefended province that is raided loses a building and most of its villagers. The land stays yours.
- **Rivals** at war march on weak provinces. A captured province keeps its buildings.
- **Guards.** Leave a regiment of a passing army as a guard (up to four). A palisade makes attackers break a gate. Each watchtower adds a band of archers.
- **Rival land.** Rivals claim land too, up to two provinces plus two per town they hold. When a nation falls, its land goes free.
- **Not towns.** Land provinces do not count toward "hold every town", tribute demands, peace prices or a nation's survival.
