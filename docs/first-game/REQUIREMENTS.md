# Citadels & Legions — Requirements

> **Superseded in part.** The game was redesigned around one city, four ages, research, raids and missions. The current design is in [DESIGN.md](DESIGN.md); this file keeps the original brief and history.

*A fantasy city-builder, real-time strategy and hero RPG in one game.*
Think "a city-builder meets a mass-battle wargame": you grow a city-state, decide which races live in it, turn its people and gold into armies you equip yourself, and lead them with heroes into real-time battles with thousands of soldiers.

## 1. Vision and pillars

| Pillar | What it means for the player |
|---|---|
| **Your city is your army** | Soldiers are recruited from the people who live in your city. Attract dwarves and you can field Ironbreakers; attract orcs and you get Brutes. City planning decides what army you can build. |
| **Many races, one city** | Five races with different tastes. Houses and services draw one race more than another, and some races dislike living next to others. |
| **Huge real-time battles** | Regiments of 40–120 soldiers, a dozen or more per side, fought in real time on a low-poly 3D battlefield with flanking, charges, missile fire and morale. |
| **Heroes matter** | Each army is led by a hero who levels up, carries looted items and uses powerful abilities in battle. |
| **A living world map** | A painted map of city-states joined by roads. Rival powers expand, declare war and march on you. |

## 2. Platforms

- **Tablet first** (landscape, touch), **laptop second** (mouse and keyboard). **No phones.**
- Runs in the browser, no install, playable from GitHub Pages.
- Touch targets at least 44 px. Everything reachable by tap; no hover-only or right-click-only actions.
- Laptop extras: mouse wheel zoom, WASD camera, Q/E rotate, Space to pause.
- Text stays short: a headline and one line per block; detail one tap away.
- Target 30+ fps on a recent tablet with ~2,500 soldiers on the field.

## 3. Game structure

Three connected layers, all in real time with pause and speed control:

1. **World map** — where city-states, roads, armies and rivals live.
2. **City** — where you build, attract people, recruit and equip.
3. **Battle** — where armies fight.

A campaign is won by holding 9 of the 14 cities or destroying every rival, and lost when you hold no city.

## 4. World map

- A hand-styled art map (parchment/painted look) of one continent with forests, mountains, snow, desert, swamp and coast.
- **14 city-states** joined by roads. Each has a home terrain that favours some races.
- The player starts with one city (choice of three). Three rival powers start with one capital each. The rest are independent.
- Armies travel along roads in real time. Arriving at a hostile city starts a battle.
- **Rivals**: grow, recruit, attack independents and each other, declare war on the player, and can be paid for a truce.
- Later: sea routes, trade caravans, alliances, events, fog of war.

## 5. City building and management

- Each player city is a **grid of plots** shown in low-poly 3D. Pick a building, tap a plot.
- **Housing** is per race: Cottages (humans), Treehouses (elves), Stone Halls (dwarves), Longhouses (orcs), Burrows (goblins).
- **Services** raise the appeal of nearby houses for some races and lower it for others (a Fighting Pit thrills orcs and drives elves away). Where you place things matters.
- People move in or leave over time depending on **appeal**: nearby services, neighbours, tax level, food, and the city's terrain.
- **Economy**: gold from taxes and markets, food from farms, ore from mines. Buildings and armies cost upkeep.
- **Tax level** (low / fair / high) trades income against appeal.
- **Military buildings** unlock unit types (Barracks, Archery Range, Stables) and equipment tiers (Forge, Runesmith). Walls protect the city.
- The People panel shows, per race, how many live here, how many there is room for, and what they are missing.
- Later: roads and traffic, districts and policies, building upgrades, fires/plagues, wonders.

## 6. Races

| Race | Character | Likes | Soldiers |
|---|---|---|---|
| Humans | Balanced, good taxpayers | Taverns, temples, markets | Footmen, Spearmen, Knights |
| Elves | Few but rich, picky | Groves, mage towers, quiet | Rangers, Bladedancers |
| Dwarves | Sturdy, love industry | Forges, mines, taverns | Ironbreakers, Thunderers |
| Orcs | Cheap, poor taxpayers | Fighting pits, barracks | Brutes, Wolf Riders |
| Goblins | Numerous, traders | Markets, pits, mines | Rabble, Slingers |

## 7. Armies and equipment

- An **army** is a hero plus up to 14 regiments. A city can also hold a **garrison** without a hero.
- Recruiting a regiment costs gold and takes that many people of that race out of the city.
- **You equip each regiment yourself**: weapon tier (Iron → Steel → Runed) and armour tier (Padded → Mail → Plate), paid in gold and ore. Higher tiers need a Forge or Runesmith in the city.
- Regiments gain experience from kills and can be refilled from the city's population.
- Armies cost daily upkeep.
- Later: siege engines, monsters, flying units, mercenaries, unit abilities.

## 8. Heroes (RPG)

- Four classes: **Warlord**, **Archmage**, **Paladin**, **Ranger**, each with two battle abilities.
- Three stats: **Might** (personal combat), **Command** (army morale), **Arcana** (ability power).
- Heroes gain XP from battles, level up, and get a stat point to spend.
- Battles drop **items** (weapon, armour, trinket) that you equip on heroes.
- A hero who falls in battle is wounded for a while, not lost.
- More heroes are hired at a Tavern; each one leads another army.
- Later: skill trees, quests, hero duels, named legendary items, permadeath option.

## 9. Battles

- Real time with pause and 2× speed; orders can be given while paused.
- Low-poly 3D field with rolling ground and trees. City assaults show the walls and give the defender a bonus.
- **Controls**: tap a regiment or its card to select, tap ground to move, tap an enemy to attack. Drag to pan, pinch or wheel to zoom, two-finger twist or Q/E to rotate.
- **Combat rules**: melee attack vs defence, weapon damage vs armour, charge bonus, spears beat cavalry, flank and rear attacks, missile fire with limited ammo.
- **Morale**: regiments rout when losses, flanking or a fallen hero break them; they can rally.
- **Hero abilities** on cooldown: fireball, blizzard, war cry, heal, rally, volley and more.
- Any battle can be **auto-resolved** instead.
- After the battle: casualties, experience, gold and item loot, city capture.
- Later: deployment phase, formations, terrain bonuses, real walls and gates, reinforcements.

## 10. Saving

- The campaign saves itself in the browser and continues on the same device.
- Later: several save slots, export/import.

## 11. What is built

**First pass:** the world map with 14 cities and 3 rivals; 3D city grid; five races with appeal and migration; gold, food and ore; 11 unit types recruited from the population; weapon and armour tiers; four hero classes with levels, stats, items and eight abilities; real-time 3D battles with morale, flanking, charges and missiles; auto-resolve; autosave.

**Second pass:**
- **Roads in cities**: buildings only work beside a road that leads to the gate. Tap or drag to lay road.
- **Deployment**: place your regiments before the battle starts; make formations wider or deeper.
- **Sieges**: walled cities have a real wall and a gate that must be battered down; defenders on the wall are sheltered and shoot further.
- **Diplomacy**: relations with each rival, gifts, trade pacts, alliances, tribute, declaring war, buying a truce.
- **Guided goals and advisor**: eight goals that teach the game, then a standing "next best step".
- **Sound and music**, generated in the browser, with volume settings.
- **Three save slots**.
- **Settings**: music, sound, text size, screen shake.
- **Win** by holding 9 of the 14 cities or breaking every rival.

The review that drove the second pass is in [REVIEW.md](REVIEW.md).

**Third pass (models and install):**
- **Soldiers**: a distinct low-poly model for each of the 12 unit types and 4 hero classes (helmets, shields, beards, tusks, mounts, capes). Faction colour only on cloth and shields; skin, steel and leather keep their own colours.
- **Animation**: legs stride when marching, weapon arms strike in melee, archers draw. Done per soldier on the graphics card, so thousands can animate.
- **Grounding**: a soft shadow under every soldier; a simpler model is swapped in when the camera is far away.
- **Buildings**: every building rebuilt with gabled roofs, doors, lit windows, timber frames and props; cobbled roads; real shadows in the city; townsfolk walking the roads.
- **Installable**: app icons, offline support and an install button, so it can sit on a tablet home screen.

Models are generated in code rather than in Blender: it keeps the download tiny and lets every soldier animate without a skeleton.

**Not yet:** neutral monster camps for heroes, sea routes and trade caravans, siege engines and flying units, hero skill trees, long-press tooltips, recorded audio, balance tuning from real play.
