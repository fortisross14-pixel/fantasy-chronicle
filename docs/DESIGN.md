# Citadels & Legions — design of the city-first game

One game is one mission: about **40–50 minutes at normal speed, 20–30 at fast**. You grow one city through four ages, hold off savage raids that arrive on a timer, and deal with neighbouring nations by trade or war. A campaign is a list of missions; each is a fresh game and can be replayed with another people, land or hero.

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

- One to three **lairs** sit near your city. A raid sets out on a timer shown in the top bar: first at about minute 7, then every 4½–5 minutes, a little sooner each time.
- Each raid is bigger and draws on nastier troops: rabble and slingers first, then brutes, wolf riders and finally trolls with a chieftain.
- You defend with your garrison, any army at home, **tower archers** from each Watchtower, and your **walls** once built.
- A lost raid costs three tenths of your gold, food and wood and some people. It never ends the game.
- March out and **burn a lair** to stop its raids; lairs grow stronger the longer they stand.

Raid size by number: 2, 3, 4, 4, 5, 6, 6, 7 regiments for raids one to eight, against your limit of 4 / 6 / 8 / 10. Keeping pace with the ages keeps you ahead of the raids.

## Other nations

Three nations can trade, ally, demand or pay tribute, and go to war. Missions decide which of them are active; the rest keep to themselves. A nation that takes your capital ends the game.

## Missions

| # | Mission | Goal | Gold medal |
|---|---|---|---|
| 1 | First Hearth | Reach Township, 80 people, beat one raid (guided) | 18 min |
| 2 | Timber and Stone | Township, 80 arms and 300 stone in store, 150 people | 26 min |
| 3 | The Bone Pit | Destroy both raider lairs | 30 min |
| 4 | Good Neighbours | Two trade pacts, hold three cities | 32 min |
| 5 | Age of Iron | Kingdom, seven regiments, 260 people | 34 min |
| 6 | The Long Night | Beat off eight raids | 36 min |
| 7 | Rival Crown | Destroy the Ironfang Horde | 42 min |
| 8 | Empire | Empire age, five cities, the Great Monument | 50 min |
| ∞ | Free Realm | Hold eight cities, any way you like | 50 min |

Each mission unlocks the next. Replay value comes from five peoples × three lands × four heroes, and from beating the medal time.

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

**How this was checked.** A simple automated player was run through several missions to catch dead ends and crashes; it finishes the first mission in about 14 minutes. It plays badly, so the later-game pacing still needs a human to judge.
