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

The city is a 64 × 48 grid of small tiles. Buildings take up real room:

| Size | Tiles | Examples |
|---|---|---|
| Road | 1 × 1 | Drag to lay. A building works only beside a road that reaches the gate. |
| Small | 3 × 3 | Well, Watchtower |
| Home | 4 × 4 | Cottage, Treehouse, Stone Lodge, Longhouse, Burrow |
| Workshop | 5 × 5, 5 × 6 | Hunter's Lodge, Windmill, Bakery, Smelter |
| Yard | 6 × 6, 6 × 8 | Lumber Camp, Quarry, Mine, Forge, Tavern, Library, Farm |
| Hall | 8 × 6, 8 × 8, 8 × 10 | Barracks, Archery Range, Market, Stables, Temple, Town Hall |
| Great work | 10 × 10, 10 × 12 | Citadel, Great Monument, Grand Temple |

**Bulldoze and move.** Above the building list are two tools:
- **Bulldoze:** tap or drag over buildings and roads to clear them. A finished building returns half its cost, a site all of it. The town hall stays.
- **Move:** tap a building to pick it up, then click where it should go. It keeps its people and its progress, and moving is free. R turns it; Esc puts it back.

In a province, select a building and press Move.

**You see it happen.** Placing or clearing raises a puff of dust. When a building is finished it bounces, throws gold sparks and shows what it adds ("+24 homes", "+18 wood", "+3 regiments").

**Placing.** Pick a building and it floats over the grid under the pointer, its footprint green (it fits) or red (it does not). Every building must touch a road, and the outline leans onto a road within two tiles of the pointer. Click or tap to place it. The building stays in hand for the next one, so a row of houses takes a few clicks. R turns it and Esc puts it down. On a tablet, drag a finger to move the building and lift to see where it is, then tap to place.

**Construction.** A placed building is a site, and it does nothing until it is finished.
- **Crews.** Builders walk out from the town hall. The town hall keeps one crew, and every 120 people add another, up to four (Masonry adds one more). Each crew raises one building at a time, the oldest site first.
- **Build time** is 6 seconds plus a fifth of the building's total cost, capped at 200 seconds. A cottage takes 11 seconds, a barracks 26, a temple 48 and the Great Monument 200.
- **Cancelling** a site returns its full cost. Demolishing a finished building returns half.

**Homes grow (Anno-style).** A house has three tiers and moves up as services reach it:

| Tier | Needs nearby | People |
|---|---|---|
| Cottages | nothing | base (24 for a human cottage) |
| Townhouses | a well, plus a tavern (or a moon grove or fighting pit) | half again (36) |
| Burgher houses | the above, plus a market and a temple (or a mage tower) | double (48) |

Grown houses stand taller. The house panel says what the next tier needs.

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

Battles run at 70% of real time (fast is 1.4×), so manoeuvres can be read and answered.

- Regiments are **30–40 soldiers** (cavalry 20, swarms 60, war-beasts 8).
- **Soldiers are people.** Training a regiment calls up its soldiers from your homes: 40 footmen leave 40 humans' worth of homes, and those workers and taxpayers are gone. Militia come from the founding people, and every other regiment from its own people. Ten people always stay home. Thinned ranks refill from your homes while the regiment rests in a friendly town. Sending a regiment home returns its soldiers to homes with room. Soldiers eat 0.05 food a minute each.
- **Barracks set the limit.** Each military building quarters regiments: a barracks 3, an archery range 2, stables 2, the War Pens 1 and the Citadel 2. A barracks built in a province adds 2 more. Conscription and Grand Strategy each add 2, and the War Drums and the Swarm oath each add 1. When every barracks is full, build another, in the city or in a province.
- **Training happens inside buildings.**
  - Select a barracks, archery range, stables or War Pens to train what it can raise. Each has a queue of up to 3 and trains one regiment at a time. Training takes 20 seconds, plus half a second per soldier, plus a tenth of the cost (footmen take 48 s); Drill makes it a fifth faster.
  - The cost is paid and the soldiers called up when you queue it. Cancelling returns both.
  - A finished regiment joins an army in the city, or the garrison.
  - A province barracks trains infantry of the first two ages, who stay to guard that province.
- **Research happens inside buildings too.** Each building researches one thing at a time, so the town hall, the library and the barracks can each research at once. The research list points you to the building.
- War-beasts (Trolls, Treants, Rune Golems) are eight huge creatures that need the War Pens and Beast-taming.
- Gear tiers are bought per regiment with **arms**, once the research is done.

## Raiders (the Factorio rule)

Raids come from outside the nations, from raider lairs and later from their stronghold. They grow with every wave, so the land you hold has to be able to pay for its defence.

- **Named in advance.** Each raid picks its target when it is planned: any province you hold, weak and well-built ones first, the capital now and then. Three minutes before it strikes, the scouts name the province:
  - the top bar reads "Raid on Redfields 2:47"
  - the province is ringed in red on the map
  - its card shows the raiders' strength against its defenders
  - the advisor says what to do
- **The redeploy network.** Troops stand in garrisons at barracks (the capital) and guard posts (in provinces). From any of them, regiments can be sent to any other in 20 seconds, whatever the distance.
  - A **guard post** costs 20 wood and 30 stone, and a province barracks also counts.
  - Use **Send 1** or **Send all** on the province card. The coming raid's target is offered first.
  - Troops trained in a province barracks start in its garrison; an army standing in a province can leave regiments there.
- **Undefended provinces** burn: a building is lost and most villagers flee. An undefended capital is pillaged.
- **Lairs** send the raids early on. Burning every lair stops them for nine minutes.

## The end: the raiders' stronghold

Breaking every rival no longer ends the map. **The Black Spire** rises beyond the last rival's walls, and from then on every raid comes from it.
- **Attack it** from the capital, like a lair; the march is longer.
- **Every battle there kills some of its guards**, and its raids shrink with it, down to 30% of their size. The map shows its remaining strength.
- **Razing it wins the map.**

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
| Start | 400 wood, 280 food, 150 gold, 80 stone; six homes (about 115 people), a Town Hall, a Barracks, two regiments and militia (110 soldiers) |
| Homes | 20–32 people each at the first tier (humans 24), ×1.5 and ×2 at the next tiers; +25% each with Timber Homes and Stone Homes |
| Jobs | Workshops employ 6–20; 60% of people work |
| Town Hall | 8 gold, 6 wood and 4 food a minute: townsfolk always gather a little, so a city is never stuck |
| Lumber Camp / Quarry / Mine | 24 wood (costs 10 wood, 20 gold, 5 stone, so wood can always grow) / 13 stone / 12 ore |
| Merchants | At the Town Hall or a Market, gold buys 50 wood (40), food (30) or stone (50); each purchase raises that price by a fifth, easing back every two minutes |
| Farm | 9 food, 18 milled, 27 baked |
| Smelter / Forge | 12 ore → 12 iron / 8 iron → 8 arms |
| People eat | about 3.25 food per 100 people; soldiers 5 per 100 |
| Tax | about 7.5 gold per 100 people at fair tax |
| Age costs | Township 300 food + 250 wood (120 people) · Kingdom 500 food, 400 wood, 300 stone, 250 gold (280 people) · Empire 900 food, 600 stone, 300 iron, 600 gold (500 people) |

**Early game.** Wood stays the bottleneck, but no opening dead-ends. An automated lumber-first opening reaches the Township in 5–7 minutes with every people. A houses-first opening that spends all its wood recovers through the Town Hall's trickle and reaches it at about 11 minutes, even without buying.

**How this was checked.** A simple automated player was run through several missions to catch dead ends and crashes; it finishes the first mission in about 14 minutes. It plays badly, so the later-game pacing still needs a human to judge. Every map was also run for twenty minutes with an idle player, and a full conquest of the first map was forced through to confirm the two-stage assault, the win and the legacy award.

## Provinces

The world map is split into provinces. Every place owns the ground nearest to it, out to about 330 map units. Provinces that share a border touch, and armies move from one province to a bordering one. There are no roads.

- **Your capital** is one province: entering it opens the city.
- **Rival capitals** are the only towns on the map at the start. Everything else is **empty land**, unguarded, waiting to be settled. The free towns of older versions are now large provinces.
- **Size.** Each province is small, medium or large. Size sets its clearing: 36×26, 48×34 or 60×42 tiles, against the city's 64×48. In an outpost, only that room limits how many houses and yards stand there. A town has room for 10, 20 or 36 town houses.
- **Resources.** Each province has two or three of its own, shown as icons on the map: woodland, stone hills, ore seam, fields or crossroads. Wood and food can be gathered anywhere; where they are not the land's own, they come at 60%.
- **Crossing.** Armies may march across empty, unclaimed land without stopping or claiming it. Rivals claim land by making it the goal of a march.

### Town or outpost

Tap a free province that borders yours and choose what to found. The settlers walk there, 8 seconds or more, then build what you lay out, one thing at a time in the order you laid it out.

| | Outpost | Town |
|---|---|---|
| Settlers | 10 | 20 |
| Cost | 50 wood, 20 gold | 150 wood, 60 gold, 20 stone |
| City needs | 60 people | 80 people |
| Build first | Outpost hall | Town square |
| Then | as many houses and large yards as fit (lumberjacks, quarry, mine, large farm, trading post), barracks, palisade, watchtowers | town houses, well, tavern, market, temple, one of each gatherer, barracks, palisade, watchtowers |
| People | 10 plus 20 a house | 20 plus 24 a house: ×1.5 with a well and a tavern, ×2 with a market and a temple as well |
| Gives | what the gatherers make; idle villagers pay nothing (taxes come from towns) | every resident pays tax (0.075 gold, more as homes grow); the tavern adds 5 gold and the market 12; residents eat |

- **Entering.** **Enter the province** opens its clearing, with its resources at the edge: trees, rock, ore or wheat. **Back to the map** leaves it.
- **Builders.** Ten villagers build at the normal pace. Woodcutters, quarries and mines stand at the edge, by the trees or rock.
- **Lumber is cheap in wood.** Lumberjack yards cost 10 wood, 25 gold and 10 stone, so you can always build more wood production.
- **Working.** Outposts are where resources come from in bulk. Each yard (8×8; a large farm is 8×10) needs 20 villagers for full pace. Output a minute per yard: wood 40, food 36, gold 24, stone 24, ore 20. Five lumberjack yards and five houses send 200 wood a minute. A town keeps one yard of each kind.
- **The city stays urban.** It may keep at most 3 farms, 2 lumber camps, 2 quarries and 2 mines (and 2 hunters). For more, found an outpost.
- **Supply.** A province's output reaches the capital only while an unbroken chain of your own provinces links it home.
- **Upkeep.** 1 gold a minute per building, except the hall, the town square and houses.
- **Goal.** Each map asks you to settle about a third of its provinces (at least 3), alongside breaking its rivals.

### Defence

- **Exposure.** Each province is rated Safe, Guarded or Exposed: the strongest hostile army within two borders, and raiders when a raid is under three minutes away, against its defenders.
- **Raiders** prefer a province they can beat over the city. An undefended province that is raided loses a building and most of its villagers. The land stays yours.
- **Rivals** at war march on weak provinces. A captured province keeps its buildings.
- **Guards.** Leave a regiment of a passing army as a guard (up to four). A palisade makes attackers break a gate. Each watchtower adds a band of archers.
- **Rival land.** Rivals claim land too, up to two provinces plus two per town they hold. When a nation falls, its land goes free.
- **Not towns.** Land provinces do not count toward "hold every town", tribute demands, peace prices or a nation's survival.
