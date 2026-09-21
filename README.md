# Fantasy Chronicle v1.01

A deterministic fantasy-world Chronicle simulator built with React, TypeScript and Vite. The game follows eight kingdoms, dynastic families, permanent schools, eight competing guilds and hundreds of fighters across tournaments, contracts, relic challenges, wars and political succession.

The core design principle is **history you can inspect**: fighters accumulate uncapped lifetime Fame, guild Prestige rises and falls by season, tournaments preserve champions and records, kingdoms preserve ruler lineage and territory history, and rare Iconic Moments become the permanent mythology of the save.

## v1.01 — Suspense, Heraldry & World-Pacing Polish

### Spoiler-free Grand Convergence
The Grand Convergence no longer reveals the semifinals or final before the player chooses what to do.

- Early rounds can be resolved to the Final Four.
- Both semifinal results remain hidden.
- Each semifinal offers **Simulate fight** or **Skip combat**.
- Simulate jumps directly into the turn-based combat replay.
- Skip resolves the match without interrupting the bracket flow.
- The final remains hidden until both semifinalists are known, then uses the same Simulate / Skip choice.
- The live bracket fills only when a result has actually been revealed.

### New heraldry
The eight kingdoms now use distinct medieval vertical banners and the eight guilds use dedicated heraldic badges. These assets are reused across profiles, rankings, identity cards and navigation so organizations are recognizable at a glance.

### Iconic Moments are rare again
The Iconic Moments feed is intentionally selective. A normal year can have none; a remarkable year can have a few. The engine prioritizes events such as:

- a long-unsolved or repeatedly failed legendary contract finally being completed;
- a young first-time champion defeating a Legend or Generational fighter;
- a major late-round tournament upset;
- a legendary farewell-season final;
- the end of a three-year championship reign;
- a true three-peat;
- a new Soul Guild;
- a civil-war dynasty takeover;
- a kingdom becoming an Empire.

The current year is capped at four Iconic Moments so ordinary results remain in the Chronicle without diluting the mythology feed.

### War cadence rebalance
International and civil wars were tuned so the world is not routinely silent for six-plus years but also does not stay in permanent war.

- at most two simultaneous active wars;
- low chance of overlap when one war is already active;
- rising international-war pressure after two or more quiet years;
- a prolonged drought eventually forces a new territorial conflict;
- civil-war cooldown reduced and weak-successor crises are slightly more likely.

Wars still transfer only disputed territory. Core provinces never change hands.

### Quality-of-life pass
- school prospects are ranked by current Power, then Fame;
- student lists can sort by Power, Fame or Peak Power;
- guild badges replace generic guild icons in identity surfaces;
- deeper breadcrumbs cover year phases, combat replays, contract replays and special event screens;
- the persistent **Back** control remains available on all non-World pages;
- entity links remain cross-connected throughout fighter, guild, family, school, kingdom, contract and tournament pages;
- empty Iconic Moments now explicitly explain that no event met the rarity threshold instead of looking broken.

## Current major systems

### Chronicle entities
- 8 kingdoms with permanent core provinces and disputed land/sea territory
- 192 persistent families with changing social roles and royal dynasties
- 32 permanent schools with student cohorts, alumni and annual histories
- 8 permanent guilds with Power, annual Prestige, relic ownership and season records
- persistent fighters with family, school, guild, discipline, element, personality and career history

### Fighter careers
- Common / Uncommon / Rare / Epic / Legend / Generational rarity
- five fixed development paths: Young Warrior, Wise Learner, Steady Hand, Late Bloomer and Long Prime
- uncapped lifetime Fame
- rivalries and relationships
- signature techniques and personality traits
- farewell seasons, retirements, injuries, death and Hall of Legends
- fixed 128×128 portrait pools; no runtime procedural avatars

### Combat and adventure
- turn-based fights with HP shown every turn
- stat-driven damage, healing and Speed-based extra actions
- Combat / Exploration / Heist / Rescue contracts
- seasonal guild contract assignments
- three-stage year-end Grand Contract
- 20 Minor + 3 Major guild relics
- 4v4 Relic Challenges
- Soul Guild state when one guild owns all three Major Relics

### Tournaments and annual flow
**Opening → Spring Contracts → Summer Contracts + Kingdom Championships → World Juniors → Autumn Contracts → Relic Challenges → Grand Convergence → Grand Contract → Year-End / Off-season**

Tournament editions preserve complete history, repeat champions, streaks, major upsets and fighter career records.

### Politics and territory
- ruler succession and permanent ruler lineage
- civil wars driven by weak crowns and powerful noble challengers
- family faction choices during civil wars
- international wars over 16 disputed land + 16 disputed sea provinces
- Kingdom → High Kingdom → Empire progression by disputed territory held

## Persistence
Three local save slots use IndexedDB. Current world/save schema: **v101**. Earlier saves are migrated forward with defaults for newer Chronicle fields and heraldry references.

## Development

```bash
npm install
npm run dev
```

Production validation:

```bash
npm run typecheck
npm run build
```

## Deployment

### GitHub Pages
The repository includes `.github/workflows/deploy-pages.yml`.

1. Push the repository to GitHub.
2. In **Settings → Pages**, choose **GitHub Actions** as the source.
3. Push to `main` or run the workflow manually.

Vite base-path handling is included for `username.github.io/repository-name/` deployments.

### Vercel
`vercel.json` is included.

### Netlify
`netlify.toml` and `public/_redirects` are included.

## Project structure

```text
src/
  app/              routes and responsive navigation
  components/       shared Chronicle UI and simulators
  data/             types, world seeds, personalities, relics, portrait registry
  engine/           deterministic simulation, combat and story systems
  persistence/      IndexedDB saves and migrations
  screens/          world/entity/history/showcase screens
public/assets/
  flags/             8 kingdom medieval banners
  guilds/            8 guild heraldic badges
  families/          family crests
  schools/           school badges
  portraits/         fixed fighter portrait pools
  monsters/
  artifacts/
```

## License
MIT — see `LICENSE`.
