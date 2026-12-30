# Design

Two feelings, in turn: *"I'm making my castle safer... wait, there are no towers on that side"* and *"this castle looks amazing."*

## The day and the night

A castle is a number of nights. By day you gather, build and mend, with a clock running (about three minutes the first day, two after that). The horn starts the night early; the time given up comes back as stone at dawn. Every tower needs a crew from the same people who work and fight, and at night the masons mend what is breaking, for wood. At night they come by one or more roads. At dawn there is tribute, and the soldiers who fell are replaced.

The scouts' view is the heart of it. It paints the ground nobody watches, draws each road from the map edge to the keep, and grades it: open, weak, guarded, strong. The enemy looks too: the further you get, the more often the main blow falls where you are weakest.

Some nights are different: blood moon (a third more, double tribute), fog (towers see a fifth less far), storm (lightning strikes). Some days a visitor offers a choice.

## The Yard

Free building on the first land with everything won so far: no prices, no clock, no enemies, its own save. It exists to test one question: is placing a piece fun by itself? See `docs/LOOPS.md`.

## The lesson (castle 0)

Blossom Glen: one road, three nights, and Crumb, Gorm's little brother. A master mason explains one thing at a time (`src/game/lesson.ts`); what to press glows, marks on the ground show where, and drawers appear only once they are explained. The sun waits until each step is done, missing materials are topped up, and the keep cannot fall. It can be skipped, and castle 1 is open to anyone who has played before.

## The main building

The keep is a core with one floor per level (five at most). Halls and towers are added to it as free shapes: pick one, and it stands against the keep in green with arrows round it.

- Arrows pull it wider, deeper or higher; the round arrow turns it in steps of 15 degrees; dragging slides it along the building. It always keeps touching the keep or a part that does. The panel has the same steps as buttons.
- The building is laid anew for every size: more windows, longer roofs, more domes, its own footing and, beyond the terrace, its own door and steps.
- A hall may not stand inside another hall, but a tower may rise out of one. Water, steep ground, walls and houses stop it.
- A higher keep allows more parts (3, 6, 9, 12, 16) and bigger ones: `limits` in `src/castle/parts.ts`.
- Price: every floor costs 1.45 times the one below, and the ground covered counts more than in proportion. What a part gives grows a little slower than its size. Making it smaller gives something back.
- Halls: great hall (homes), storehall (stores), guard hall (soldiers), chapel (essence), treasury (gold), library (towers), royal rooms (splendour).
- Towers: round (archers who shoot), strong (keep strength), bell (workshops), wizard (powers return sooner), lantern (splendour).
- Tops: steep roofs, battlements, great spire, golden dome.

Prices and effects are `PARTS` in `src/game/data.ts`, shapes are in `src/castle/keep.ts`, places and sizes in `src/castle/parts.ts`. A castle saved before the keep came in parts is given the finished keep of its level (`FULL`), so it never looks poorer than it was.

## Soldiers

Trained in a building (`TRAIN` in `src/game/data.ts`):

| Soldiers | Where | What must stand |
|---|---|---|
| Swordsmen | Barracks | nothing more |
| Pikemen | Barracks | Smithy |
| Bowmen | Archery range, or barracks | Archery range |
| Knights | Barracks level 2 | Smithy level 2 (won at castle 6) |
| Royal guard | Barracks level 3 | Smithy level 3 (won at castle 9) |

Barracks hold one squad more than their level, a range one a level. Pull a building down and its squads leave.

## The ten castles

| | Land | Nights | Who comes last | Won for the next castle | Splendour |
|---|---|---|---|---|---|
| 1 | The Green Vale | 6 | Gorm the Belly | Ballista, Pikemen, Fountain | 120 |
| 2 | Riverford | 7 | Old Mother Weed | Mangonel, Bowmen, Statue | 150 |
| 3 | The Amber Downs | 8 | The Black Rider | Arcanum, Mage tower, Thunderbolt, Thatched roofs | 190 |
| 4 | The High Pass | 9 | The Quarry King | Great walls, Third level for every tower and building, Chapel, Topiary | 240 |
| 5 | Frosthold | 10 | Hrim, Jarl of Ice | Frost spire, Killing frost, Fourth keep, White marble | 300 |
| 6 | Stormcliff | 11 | Stormwing | Knights, Copper roofs, Column | 360 |
| 7 | Duskmire | 12 | The Threefold | Ember tower, Falling star, Rose arch | 420 |
| 8 | Sunscar Canyon | 13 | Behemoth | Fifth keep, Gilded roofs, Dark stone | 480 |
| 9 | The Winter Fork | 14 | Vael the Unburied | Royal guard | 540 |
| 10 | The Ashen Crown | 15 | Ashmaw | Endless nights | 600 |

Three crowns: the castle stands; the keep never fell below 60%; the splendour was reached.

## Defence

| Tower | Good at | Blind spot |
|---|---|---|
| Archer | Everything a little, also in the air | Armour |
| Ballista | Trolls, riders, a whole line at once | Slow |
| Mangonel | Crowds, far away | Close by, the air |
| Mage | Armour; leaps from foe to foe | Needs essence |
| Frost | Slows all in reach | Little harm |
| Ember | Terrible close by | Short reach, the air |

Height gives reach. Walls make them walk where you want. Each kind of enemy has its own way in: sappers go for walls, rams for gates, catapults for towers, gargoyles over the top, wraiths straight through.

## Money

Wood, stone, gold, essence. The keep gives a little of each, so nobody can be stuck for good. Every land has stone, gold and at least three groves within reach; `npm test` checks that.

## What ties one night to the next

- **Answers.** At dawn the enemy looks at what killed it: arrows bring shields, engines loose ranks, magic cold iron; walls that held bring sappers, and one strong side sends the main blow to the weak one. An answer takes the place of other enemies and fades after two nights if you change. Squire: one, from the middle of the castle. Knight: one from the second night. Legend: two, the second not shown.
- **Spoils.** Each dawn one of two (three when the horn was sounded early). Unchosen ones are taken at dusk.
- **Guests.** At 50, 100 and 150% of the splendour goal two people ask to stay, and one can.
- **Chapters.** Every third night is a set piece: the rush, the siege, or over the walls. The morning after closes a chapter and is a good place to stop.
- **Two ways.** At level 3 every tower learns one of two things. `npm run ways` sets them side by side.
- **Plans.** Crowns buy plans; two come along to a new castle, three after castle 5, four after castle 10. Each changes the first day and has a price.

All of it is in `src/game/loop.ts`; why it is built like this is in `docs/LOOPS.md`.

## Three ranks

Every castle but the lesson can be held as Squire, Knight and Legend. Winning one opens the next for that castle; the road to the next castle needs Squire only. Each rank has its own save, so trying Legend never touches the castle built as Squire.

- **Squire**: the castle as listed above.
- **Knight**: more and stronger enemies, who come a night sooner, from more sides, and look harder for the weak one.
- **Legend**: all of that again, two nights sooner. The boss of the castle before comes halfway, weakened; beating it wins nothing but the night. No way back to the morning: if the keep falls, the castle is gone. It is measured with every gift in the game, so it may be out of reach until later castles are won.

`HARDER` in `src/game/data.ts` has one number per castle and rank, `ranked()` turns it into attacks: a bit over half goes into numbers, the rest into strength, so the last nights do not grow too crowded to draw.

## Balance

`npm run balance -- <castle> <skill>` lets a robot play a whole castle in seconds. The aim: skill 0.7 wins most castles with the keep hurt in the later ones; skill 0.2 loses some of the last four. Prices, waves and gifts are all in `src/game/data.ts`.

For the ranks add `- <rank> <seed>`, for example `npm run balance -- 8 1 - 2 7` for castle 8 as Legend; `HARD=2.5` in front tries another number. Measured in December 2026 with answers, spoils, guests and stakes: as Squire skill 0.8 wins 10 of 10, as Knight 12 of 13, often with a hurt keep. As Legend, skill 1 with every gift wins 11 of 22, each castle at least once; castles 4 and 7 won only 1 in 4 or 5 and were eased a little afterwards, not measured again.

## Look

Everything is built by code. Stone, roofs, wood, earth and rock are photo scans from Poly Haven (CC0), tuned and packed by `tools/scans.py`; marble, gold, glass, cloth, meadow and snow are painted by `tools/textures.py`. Torches light the walls at night. The picture setting picks itself for the device, and drops by itself when the game runs slowly.

Panels are midnight enamel in a thin gold line. The arch at the top is the day: the sun walks over it, then the moon. Red always comes with a word or a pattern, never alone. Shaking and bright flashes can be turned off.

## Saves

Kept in the browser's database, with a second copy, at every dawn and every 20 seconds by day. Options shows when it was last saved, can save to a file and read it back, and can look for a newer version of the game.

## On a phone

`PHONE` in `src/ui/bits.tsx` (up to 620 px wide, or up to 480 px high) and `src/ui/phone.css` say the same rule. One slim head (`PhoneTop`: stores, the night, speed, the eye), one row of tabs, and one panel at a time from below; on its side the panel stands at the right. Rates, splendour and guests are one touch away in the stores, the horn is in the scouts' report, the camera in the menu. The view opens wider on a tall screen (`Stage.resize`), and `Play.uncover` keeps what you chose above the panel.

Grass lies in three fixed layers (`LAYERS` in `src/world/trees.ts`). Never tie its spread to the zoom: then every blade slides over the ground.
