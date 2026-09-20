# Fantasy Chronicle v0.10

## Narrative campaign staging

- Spring, Summer and Autumn now open with a **pre-results campaign briefing** instead of immediately dumping outcomes.
- The game spotlights 2–3 contracts automatically: the hardest assignment, the longest-open contract, and a major hero-vs-threat matchup.
- Every other seasonal contract can be selected for follow-up or skipped; all contracts still resolve in the world simulation.
- After resolution, the campaign page summarizes the meaningful outcomes and exposes direct turn-by-turn replay links.
- The **Grand Convergence is incremental**: reveal the 32-fighter field and favorites, simulate only to the semifinals, resolve Semifinal 1 and Semifinal 2 separately, then simulate/watch the final.
- Tournament narration updates after each stage, calling out favorite eliminations, upsets, remaining contenders, and whether the champion is new, back-to-back, or returning after multiple years.

# Fantasy Chronicle v0.8

A deterministic persistent-world fantasy Chronicle built with **Vite + React + TypeScript**. It follows eight kingdoms, 192 houses, 32 schools, eight guilds and hundreds of fighters across decades, with local IndexedDB saves and permanent historical records.

## Quick start

```bash
npm install
npm run dev
```

Production:

```bash
npm run build
npm run preview
```

## v0.8 — Seasonal Archive, Year Showcase, Relic History & Portrait Rebuild

### Clickable Year Summary
The World screen's annual phase strip is now navigation, not decoration.

Every **SPR / SUM / AUT / REL / CON / GC / YR** tile opens the corresponding Year/Phase archive. Spring, Summer and Autumn pages show:

- every contract awarded;
- difficulty and objective type;
- the guild that received it;
- participating fighters;
- success/failure;
- direct links to the contract and turn-by-turn replay.

Summer additionally exposes all eight Kingdom Championships. Juniors, Relic Challenges, Grand Convergence, Grand Contract and Year-End each have their own phase archive.

### Guaranteed seasonal contracts
Every major guild now receives **1–2 contract assignments in each of Spring, Summer and Autumn**. The engine creates additional compatible contracts when the board cannot supply enough work.

This means every guild normally finishes a year with **3–6 standard contract expeditions**, before the Grand Contract. Guild annual history now counts actual assignments and actual resolved wins rather than only distinct contract IDs.

### Year-End Showcase
Each completed year now has a dedicated **Year Showcase** page containing the three end-of-year spectacle layers:

1. **Grand Convergence final** — full turn-based championship replay with HP after every turn.
2. **Grand Contract final objective** — both finalist guild runs can be simulated turn by turn.
3. **Major Relic Challenges only** — the three Soul-Guild relics are the relic battles surfaced in the annual showcase.

The Year-End screen and Chronicle history both link directly to this showcase.

### Relics now have true history pages
Every relic now has its own profile containing:

- current owner;
- exact combat/contract effect;
- prestige value;
- complete challenge archive;
- chronological ownership history;
- links to every challenge replay that caused ownership to change.

Ownership history is stored permanently. Older v0.7 saves reconstruct as much history as possible from their existing Relic Challenge archive.

### Filters
**Families** now support simultaneous filters by:

- Kingdom
- Family type

**Fighters** now support simultaneous filters by:

- Kingdom
- discipline/type (Sword, Martial, Wizard, Poison, Ranger, War, Shadow, Mystic)
- career status
- name
- sort mode

### Portrait pool rebuilt
The old contact-sheet-derived portraits have been removed.

v0.8 contains **136 fixed 128×128 portrait assets**:

- **12 elite portraits per kingdom** for Epic / Legend / Generational fighters;
- **5 clean reusable portraits per kingdom** for Common / Uncommon / Rare fighters.

The pool is entirely static artwork: there is no runtime procedural avatar generation. Existing saves are remapped to the new pool on load.

### Existing v0.7 systems retained
- turn-based fighter combat with HP, speed-driven extra actions, healing and 2–10 turn fights;
- Combat / Exploration / Heist / Rescue contracts;
- three-stage Grand Contract;
- 20 Minor + 3 Major guild relics;
- Soul Guild state;
- 4v4 Relic Challenges;
- 16 disputed land + 16 disputed sea provinces;
- Kingdom → High Kingdom → Empire progression;
- ruler lineage, civil wars and dynastic turnover;
- tournament history and records;
- uncapped lifetime Fighter Fame;
- annual Guild Prestige;
- development paths, rivalries, Hall of Legends and farewell seasons.

## Annual flow

**Opening → Spring Contracts → Summer Contracts + Kingdom Championships → World Juniors → Autumn Contracts → Relic Challenges → Grand Convergence → Grand Contract → Year-End / Off-season**

## Persistence
The game uses three IndexedDB save slots. **Schema v8** migrates prior worlds and adds:

- seasonal phase labels to every contract attempt;
- permanent relic ownership history;
- remapping to the rebuilt portrait pool.

## Deployment

### GitHub Pages
`.github/workflows/deploy-pages.yml` is included.

1. Push the repository to GitHub.
2. In **Settings → Pages**, choose **GitHub Actions**.
3. Push to `main` or trigger the workflow manually.

### Vercel
`vercel.json` is included.

### Netlify
`netlify.toml` and `public/_redirects` are included.

## Project structure

```text
src/
  app/              routes and responsive navigation
  components/       shared Chronicle UI and simulators
  data/             types, world seeds, relics and portrait registry
  engine/           deterministic simulation and combat systems
  persistence/      IndexedDB saves and migrations
  screens/          world/entity/history/showcase screens
public/assets/
  flags/
  families/
  schools/
  portraits/
  monsters/
  artifacts/
```

## License
MIT — see `LICENSE`.
