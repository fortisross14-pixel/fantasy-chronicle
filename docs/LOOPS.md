# The game loop

Status: **all seven steps are built.** Step 1 passed: a person called it fun. What was built and measured stands under each step. Numbers marked * are starting values for the robot player to correct.

## What the audit found

Read from the rules and from four robot games as Squire (castles 1, 4, 7, 10). The robot builds little for beauty and stops at keep 4, so a person will waste somewhat less than it does.

| Finding | Evidence | Verdict |
|---|---|---|
| Wood and gold die in the last third of a long castle | Castle 10: about 3,400 of each lying in stores of 3,600 from night 11 to 15. Castle 7: 4,300 of 4,300 on the last night | Dead resources |
| People stop mattering | Castle 10: 35 used of 129. Castle 7: 39 of 144 | Dead resource |
| Stone is the only real price | 279 to 744 in hand while the rest is full | Healthy, but alone |
| The horn pays gold | A reward in the currency that is already full | Dead reward |
| Splendour is a score | It gives gold at dawn (dead late) and one crown | Beauty and safety are not connected |
| Crowns do nothing | Up to 90 can be won, none can be spent | Faucet without a sink |
| Tower levels 2 and 3 | Range, speed and harm only | Bigger numbers, no new decision |
| Knight and Legend | Mostly a multiplier on number and strength | Number inflation |
| Endless nights | 12% more every night, for ever | Treadmill |
| After castle 10 | No gift, plan or option left to win | No reason to return but the badge |

What already works and stays: the red ground, the choice of land, the keep in free shapes, visitors, separate saves per rank.

## 1. Core loop

**Place a piece of castle → hold the night with it → choose one spoil at dawn → build it into the weak spot → the enemy answers what you built.**

Primary verb: **place**. It feels good alone because each piece does three visible things at once: it snaps into the castle, the red ground around it clears, and the enemy's road bends. It is a drawing tool and a puzzle in one hand movement.

*Test in isolation:* the Yard, a mode with free materials, no enemies, no clock and no score. If five minutes there is dull, the verb is redesigned before anything else below is built.

## 2. Session loop

A castle takes 25 to 60 minutes, too long for one sitting. It is cut into **chapters of three nights, about 12 minutes**.

- **Start:** one card: what the enemy learned, which side is open, what the chapter ends with.
- **Goal:** hold three nights. The third is always a set piece (first siege engines, a guest boss, the last boss).
- **End:** the castle's picture, what held and what fell, the next threat by name, and two buttons: go on, or rest here. Resting is a proper ending, not a pause.

## 3. Meta loop

| Persists | Changes future play by |
|---|---|
| Gifts (exist) | New towers, soldiers, stone and roofs |
| **Crowns** (exist, unspendable) | Bought **plans** |
| **Plans** (new, 12) | You bring two to a castle, later four. Each changes the opening, none is a plain bonus |
| Castles held (exist) | Next rank opens; the castle can be visited and built on |

Example plans: *Old ring* (a ruined stone wall already stands; mend it or clear it for stone), *River trade* (market from day one, no gold mine), *Exiles* (bowmen from the start, one house less room), *Watch fires* (fog never blinds towers, but the enemy sees your weak side too), *Second road* (you choose which road is attacked first).

Plans are bought for good and swapped freely between castles. There is no wrong purchase.

## 4. Economy

| Resource | Kind | Faucets | Sinks today | Sinks added |
|---|---|---|---|---|
| Wood | Soft | Woodcutters, dawn | Building, palisades | **Mending at night**; stakes on a road |
| Gold | Soft | Houses, farms, mines, kills | Nearly all, too little late | **Masteries**; calling a guest early |
| Stone | Scarce | Quarry on rock only | Walls, towers, keep | none needed |
| Essence | Scarce | Arcanum, chapel | Magic towers, powers | Magic masteries |
| People | Limit | Houses, great hall | Work, squads | **Crews**: archer tower 1*, others 2* |
| Splendour | Threshold | Beauty, keep, walls | None | **Guests** at 50, 100 and 150% of the goal |
| Crowns | Scarce, for good | Up to 3 per castle and rank | None | **Plans**, 2 to 6* each |

- *Mending*: at night, press a hurt wall or tower to spend wood and send masons. It is the missing verb of the night, and it empties the wood store exactly when things go badly.
- *Crews* make a house a defensive building: more towers or more workers, not both.
- *The horn* stops paying gold. Sounding it early shows **three spoils at dawn instead of two**.
- Splendour above 150% gives nothing more, and says so.

## 5. Progression

**Vertical (power):** keep level, wall kinds, tower levels 1 and 2.
**Horizontal (options):** masteries, guests, plans.

**Masteries.** Level 3 of a tower is a fork. You pick one, per tower:

| Tower | One way | Or the other |
|---|---|---|
| Archer | *Flares*: marks one foe, every tower prefers it | *Hoardings*: also shoots straight down at its foot |
| Ballista | *Chain bolt*: pins a giant for a few seconds | *Net*: brings flyers to the ground |
| Mangonel | *Fire pots*: leaves burning ground | *Rubble*: closes a road until cleared |
| Mage | *Ward*: shields the towers beside it | *Leap*: jumps further, hits ghosts fully |
| Frost | *Black ice*: foes slide, turn slowly | *Shatter*: slowed foes break when struck hard |
| Ember | *Oil ditch*: you choose when to light it | *Bellows*: long reach in one direction |

**Guests.** A fine castle draws people. At each splendour mark two ask to stay and you take one: a master mason (mending costs half), a falconer (sees the hidden road), an abbess (the fallen return at midnight, not dawn), a siege master (move one tower each day). This is the link between "this castle looks amazing" and "my castle is safer".

| | Early (nights 1 to 3) | Middle | Late |
|---|---|---|---|
| Short of | Wood, time | Stone, people | Crews, essence |
| Question | Which side first? | More walls, or better towers? | What will they answer next, and what do I give up? |
| Night verb | Watch, send soldiers | Mend | Mend, light, call powers |

## 6. Escalation: the enemy answers

At dawn the army looks at what killed it and changes. The scouts tell you, a full day ahead.

| You leaned on | They answer with | Your way out |
|---|---|---|
| Arrows | Shield bearers | Heavy or magic, or shoot from the side |
| Mangonels | Loose order and flyers | Archers, nets |
| Long walls | Sappers, ladders | Ditch, soldiers on the wall |
| One strong side | The other side | Rubble, a fast squad |
| Magic | Hexed armour | Plain steel |

An answer **replaces** part of the attack, it does not add to it. It fades after two nights if you change. Squire: one answer from the middle of the castle. Knight: one every night. Legend: two at once, and one hidden. In return the rank multipliers in `HARDER` come down as far as the robot allows. Endless nights grow by answers, not by 12%.

Opportunity grows too: the harder the answer, the better the spoil that is offered.

## 7. Choices that matter, one per cycle at least

- **Dawn:** one spoil of two (or three). For example 180 stone, or a captive who names tomorrow's side, or a free crew. It shapes the next night directly.
- **Day:** crews or workers.
- **Dusk:** sound the horn now for a third spoil, or use the time.
- **Night:** which wall gets the wood.
- **Chapter:** guest or guest; which mastery.

## 8. Feedback for placing

- Before: the red ground clears live under the ghost; the road redraws; price and crew at the cursor.
- The moment: a drop of a few centimetres, dust along the footing, a stone thud that differs by material and size, a tiny camera nudge. Under 100 ms.
- After: scaffolding, a flag when done, the grade of the road ticking up ("weak" to "guarded") with its own sound.
- Refusal: the ghost shakes and says why in five words.
- Undo is free the same day, so trying is never punished.
- At night: the piece you placed today is named once when it saves you ("the north tower turned them").

## 9. Why come back

1. The chapter ends on a named answer: "They are building shields."
2. A guest is on the road, two nights away.
3. The next plan is a crown or two short, and you know which castle holds one.
4. A new pair of plans makes an old castle a different puzzle.
5. The castle itself, one hall short of perfect.

No daily rewards, no timers, nothing lost by staying away.

## Flags

- **Answers can feel like punishment for playing well.** Hence: announced a day ahead, replaces instead of adds, fades.
- **Mending can become clicking.** One order per wall, masons walk there, at most three at work.
- **Crews can slow the fun of placing.** If the Yard feels better than the game, crews go first.
- **Crowns run out** at 90. Fine: plans are complete by then. No prestige reset.
- **Percentage buildings** (smithy, library, bell) stay plain numbers for now. Accepted, not hidden.
- **Not building:** soldiers' wages, repair costs by day, daily quests, a second premium currency, random loot.

## Data

```ts
// data.ts
type Mastery = 'flares' | 'hoardings' | 'chain' | 'net' | 'firepots' | 'rubble' | 'ward' | 'leap' | 'ice' | 'shatter' | 'oil' | 'bellows';
type Answer = 'shields' | 'loose' | 'sappers' | 'flank' | 'hexed';
interface Spoil { id: string; line: string; from: number; weight: (s: Sim) => number; take: (s: Sim) => void }
interface Guest { id: string; name: string; line: string; mark: 0.5 | 1 | 1.5 }
interface PlanCard { id: string; name: string; line: string; crowns: number; open: (s: Sim) => void }
// BuildDef and TowerDef gain:  crew?: number;  masteries: [Mastery, Mastery]

// types.ts
interface Struct { /* ... */ mastery?: Mastery; mending?: number }
interface Plan { /* ... */ answers: Answer[] }

// sim.ts: Save, all optional so today's castles still open
interface Save { /* ... */ harm?: Record<Hurt, number>; answers?: { id: Answer; left: number }[]; spoils?: string[]; guests?: string[]; plans?: string[]; early?: boolean }

// store.ts: Book
interface Book { /* ... */ plans?: string[]; hand?: string[] }   // bought, and brought along
// crowns are never stored: won = sum(done), spent = sum(price of plans), so they cannot drift apart
```

Flow: `day -> (horn) -> dusk -> night -> dawn: count harm, choose answers, offer spoils -> every third dawn: chapter card -> day`.

## Steps, each playable and checked on its own

1. **The Yard and the feel of placing.** Gate: a person enjoys five minutes of it. Nothing else starts before that. Built: the Yard (`Sim.yard`, kept in `Book.yard`), roads judged while aiming (`Sim.imagine`), landing and refusal (`View.land`, `View.refuse`), one step back (`Sim.remember`, `Sim.undo`), towers drawn onto walls, the day's best new tower named at dawn. Not built: price of crews at the cursor, which belongs to step 2.
2. **Economy repair.** Crews, mending, the horn. Gate: no resource sits above 90% of its store for more than 15%* of a robot game.
   Built: crews (`crewOf`: archer 1, others 2, one more a level), the horn pays stone at dawn (`Sim.dare`, `Sim.early`) until spoils exist, trade in 100, 300 or 1000. Mending did not become a new order: the masons' power was already that verb, so it now costs wood by the damage (`Sim.mending`, `MEND`) and is ready again after 14 seconds instead of 55.
   Measured, Squire: people at work at the end of castle 10 went from 24 of 115 to 82 of 166. Gate met in castles 1, 4 and nearly 7 (wood 16%); **missed in 9 and 10**, where the robot has bought all it knows by night 11 (castle 10: wood 26%, gold 16%; one Knight game in castle 9: wood 70%). Masteries are the planned gold sink; measure wood again after step 5, and add stakes only if it is still dead.
   Later: stakes (`Sim.stake`), wood for one night across one road; whoever walks in loses a fifth of its strength and is slowed.
3. **The enemy answers.** Gate: the robot that always builds the same tower loses clearly more often than the one that varies.
   Built: `Sim.study`, `ANSWERS`, marks on the troops themselves. Measured as Knight in castles 2, 4, 6 and 8, two games each: archers only lost 4 of 8, a mix won all 8. Endless nights now grow 4% and by more answers, not 12%.
4. **Spoils, guests and chapters.** Gate: no spoil or guest is the best pick in more than 60%* of robot games.
   Built: `SPOILS`, `GUESTS`, `Sim.spread`, `Sim.ask`, one card for the morning (`src/ui/Dawn.tsx`); the sun waits while it is open. The end card of a chapter and the start card of the next became one, so there is one thing to read. The horn still pays its stone and, when much of the day is left, brings a third spoil. The siege master and moving towers were left out: undo and full price back on the first day already cover most of it.
5. **Masteries.** Archer, ballista and mangonel first, the other three after play. Gate: both ways of each fork win.
   Built: all twelve (`MASTERY`, `FORK`). The robot rarely reaches level 3, so castles say little; `npm run ways` compares them directly instead. Each way beats the plain tower at something, and neither is best at everything, but fire pots do more harm than rubble in every test and nets only matter where things fly.
6. **Crowns and plans.** Six plans first. Gate: a castle opens visibly differently with each.
   Built: eight (`PLANS`), checked one by one in `tools/loops.ts`. After a win the way on leads past the castle page, so that crowns can be spent.
7. **Ranks again.** Lower `HARDER`, let answers carry the weight, measure all castles anew.
   Built, but the other way round: `HARDER` went up, not down, because spoils, guests and masteries make the player stronger than the answers make the enemy. Results in `docs/DESIGN.md`. In 41 of these games the most taken spoil was the captive with 23%; guests came out even.
   Still open: in long castles as Legend the wood store of the robot can be full for up to half the game, although stakes now give it a use.
