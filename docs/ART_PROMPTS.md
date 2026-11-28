# Art prompts

Prompts for an image generator, written to match the game's look: a deep teal-navy night palette, pale gold accents, and **faceted painterly low-poly** illustration (flat planes of colour with soft painted gradients, crisp silhouettes, warm light against cool shadow).

Use the **style block** at the start of every prompt, then add one **subject** line. Keep the same seed or style reference across a set so the pieces match.

## Style block (paste first, every time)

> Faceted low-poly digital painting, hand-painted flat colour planes with soft gradients, crisp angular silhouettes, no outlines, no text, no logos, no UI. Deep teal-navy shadows (#0b1a24 to #1d3c4c), slate-blue stone, warm gold rim light and lantern glow (#f0c070), muted saturated accents. Volumetric mist in the valleys, cinematic dusk lighting, high detail in the focal area and simpler shapes at the edges. Consistent fantasy world: medieval citadels, banners with a twin-tower crest.

## 1. Title key art (1 image)

- **Size:** 2560 × 1600 (16:10). **File:** `public/art/title.webp`
- **Prompt:** *[style block]* A great stone citadel on a faceted cliff at dusk, seen from below and to the left. A wide stair climbs the cliff to an arched gate glowing warm gold from within. Two tall blue banners with a gold twin-tower crest hang beside the gate, a pennant flies from the keep. Mist fills the gorge, a ruined aqueduct in the far distance. **Leave the left third dark and empty** for the menu.

## 2. World map plates (one per map, 6 images)

- **Size:** 3200 × 2000 (16:10), no labels, no banners with text, no interface. **File:** `public/art/maps/<id>.webp`
- **Camera:** high three-quarter bird's-eye view of a whole region, as in a strategy game map. Towns must sit where listed below (percent of width from the left, percent of height from the top) with open ground beneath each for a name plate. Dirt roads join the towns listed as linked.
- **Prompt template:** *[style block, but daylight: warm afternoon sun, long shadows, teal rivers]* Illustrated strategy-game region map, high three-quarter view. {terrain}. Settlements: {list}. Winding dirt roads link them. One sinister raider camp of bones and hide tents at {lair position}. No text.

| id | Terrain | Settlements (x%, y%) |
|---|---|---|
| `duel_horde` | Green farmland in the west turning to red-rock badlands in the east, a swamp in the south, a river down the middle | Walled human town with blue roofs (30, 56) · market town at a river bridge (46, 54) · harbour town (40, 81) · stilt village in the swamp (61, 79) · wolf-pelt hill fort (66, 48) · spiked orc fortress with red banners on red cliffs (81, 65) · raider camp (38, 66) |
| `duel_concord` | Deep green forest in the north and west, farmland in the east, a sea coast in the south, snow at the far north | Walled human town (30, 56) · forest village among giant trees (21, 34) · thorn-walled woodland town (11, 56) · cliff-top fishing town (21, 80) · snowbound watch fort (38, 14) · elven city of white spires and silver leaves (14, 17) · raider camp (16, 44) |
| `duel_hold` | Grey mountains and high passes, snow in the north-west, steppe in the south, desert in the east | Mountain gate-town (51, 30) · snowbound watch fort (38, 14) · crossroads market town (46, 54) · wolf-pelt hill fort (66, 48) · desert caravan town (88, 38) · dwarven hold carved into a peak with bronze doors (71, 19) · raider camp (56, 42) |
| `ffa3` | The western half of the continent: forest, farmland, swamp and red badlands | Combine the settlements of `duel_horde` and `duel_concord` |
| `team2`, `ffa4` | The whole continent: forest west, snow north, mountains north-east, desert east, badlands south-east, swamp south, coasts south-west | All of the above plus a desert caravan town (88, 38) and a mountain gate-town (51, 30) |

Positions will never land exactly. Send me each finished plate and I will move the town pins to fit it.

## 3. Building pictures (36 images)

- **Size:** 1024 × 1024, **transparent background**. **File:** `public/art/buildings/<id>.webp`
- **Prompt template:** *[style block]* Isometric game building on a small square tile of ground, three-quarter view from the upper left, soft contact shadow, centred, nothing else in frame, transparent background. Subject: {subject}.

| id | Subject |
|---|---|
| `cottage` | Two thatched timber cottages with a small garden |
| `treehouse` | Elven homes built into two great trees, rope bridge between them |
| `stonehall` | Squat dwarven stone lodge with a heavy slate roof and bronze door |
| `longhouse` | Orc longhouse of dark timber and hide, tusks on the gable, fire pit |
| `burrow` | Three grassy goblin mounds with round doors and crooked chimneys |
| `hunter` | Hunter's lodge with a drying rack of hides |
| `farm` | Barn and silo beside striped wheat fields |
| `mill` | Stone windmill with canvas sails |
| `bakery` | Bakery with a domed brick oven and bread on a table |
| `lumber` | Lumber camp: sawhorse, stacked logs, pine stumps |
| `quarry` | Quarry with a wooden crane and cut stone blocks |
| `mine` | Mine entrance in a rocky outcrop with a cart on rails |
| `smelter` | Brick smelter with a tall glowing chimney and iron ingots |
| `forge` | Blacksmith's forge, open front, anvil, orange glow |
| `townhall` | Timber-and-stone town hall with a clock tower and blue banner |
| `well` | Roofed stone well |
| `tavern` | Two-storey tavern with a hanging sign and barrels |
| `grove` | Moonlit grove: standing stones around a glowing pool |
| `arena` | Round wooden fighting pit with red flags |
| `market` | Market square with four coloured stalls and a fountain |
| `temple` | White temple with a columned porch and gold spire |
| `library` | Stone library with a blue roof and columned porch |
| `bank` | Counting house: pillared stone hall with a gold coin emblem |
| `magetower` | Slender violet mage tower with a floating crystal |
| `academy` | Academy with a domed observatory |
| `grandtemple` | Great temple with a gold dome and twin spires |
| `monument` | Stepped stone monument with a gold-capped obelisk |
| `watchtower` | Tall stone watchtower with a wooden gallery |
| `barracks` | Stone barracks with training dummies and a blue banner |
| `walls` | Gatehouse with battlements and a portcullis |
| `range` | Archery range with three straw targets |
| `stables` | Thatched stables with a paddock and two horses |
| `runesmith` | Dark stone smithy with glowing cyan runes |
| `warpens` | Heavy palisade pen with a caged troll |
| `citadel` | Square keep with four round corner towers |
| special | `granary`, `guildhall`, `eldertree`, `moonwell`, `wardrums`, `bloodarena`, `deepvault`, `greatforge`, `scrapyard`, `blackmarket`: describe by name in the same template |

## 4. Troop pictures (22 images)

- **Size:** 1024 × 1024, **transparent background**. **File:** `public/art/units/<id>.webp`
- **Prompt template:** *[style block]* Single fantasy soldier, full body, three-quarter view facing right, standing ready, tabard and shield in royal blue with a gold twin-tower crest, soft contact shadow, centred, transparent background. Subject: {subject}.

| id | Subject |
|---|---|
| `militia` | Townsman with a spear and round wooden shield, no armour |
| `footmen` | Human man-at-arms: kettle helm, mail, kite shield, sword |
| `spearmen` | Human pikeman: kettle helm, long pike, kite shield |
| `knights` | Armoured knight with plumed helm and lance on a barded warhorse |
| `paladins` | Gold-armoured paladin with lance on a white barded warhorse |
| `halberdiers` | Plate-armoured royal guard with a halberd and blue cape |
| `rangers` | Hooded elf archer with a longbow and quiver |
| `bladedancers` | Slender elf in silver armour with two curved blades |
| `starbows` | Elf archer in silver and gold with a tall ornate bow |
| `treants` | Towering tree-creature of bark and leaves |
| `ironbreakers` | Stocky bearded dwarf in heavy plate with tower shield and axe |
| `thunderers` | Bearded dwarf with a short handgun |
| `hammerers` | Dwarf in gold armour with a great warhammer |
| `golems` | Hulking stone golem with glowing cyan runes |
| `brutes` | Hulking green orc with a great axe and bone helm |
| `wolfriders` | Orc with a spear riding a grey dire wolf |
| `blackguard` | Orc in black plate with a greatsword and tower shield |
| `trolls` | Huge troll with a tree-trunk club |
| `rabble` | Small goblin with a spear and battered round shield |
| `slingers` | Small hooded goblin whirling a sling |
| `wargs` | Goblin with a spear riding a lean wolf |
| `firepots` | Goblin holding a smoking clay fire-pot |

Heroes use the same template: `hero_warlord` (dark plate, greatsword, cape), `hero_archmage` (blue robe, pointed hat, staff with a glowing crystal), `hero_paladin` (pale gold plate, hammer, halo), `hero_ranger` (hood, longbow, cloak).

## Sending the art back

Drop the files in a message (any size at or above the sizes given; PNG or WebP). I convert them, put them in `public/art/`, switch them on in `src/ui/art.ts`, and line up the map pins. Until then the game shows pictures rendered from its own 3D models.
