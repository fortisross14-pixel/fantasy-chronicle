# Fantasy Chronicle v0.7

A deterministic persistent-world fantasy Chronicle built with **Vite + React + TypeScript**. The game follows kingdoms, dynasties, schools, guilds and fighters across decades, with local IndexedDB saves and permanent historical records.

## Quick start

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## v0.7 — Turn Combat, Contracts, Relics & Territorial Wars

### Turn-based combat
Tournament combat is now resolved as actual turns rather than a pre-written event sequence.

- Every fighter has visible **HP** derived primarily from Endurance and current Power.
- Strength / Technique / Mind / Spirit determine the effectiveness of different disciplines.
- A large Speed advantage can grant a **second action in the same turn**.
- Heavy attacks and critical attacks can remove large chunks of HP.
- Wizards, Mystics and Plant fighters can spend actions **healing** themselves or allies.
- Element, discipline matchups, injuries, artifacts and guild relics modify combat.
- Normal fights target roughly **4–7 turns**; mismatches may end in 2–3, while extremely close fights can reach 9–10.
- The replay screen exposes every action and the HP state after each turn.

The same engine is used by tournament fights and 4v4 Relic Challenges.

### Objective-based contracts
Contracts are no longer generic success rolls. Each expedition resolves turn by turn using one of four objective models:

- **Combat** — the party must remove the enemy threat's HP before being overwhelmed.
- **Exploration** — discovery percentage grows from Mind, Speed and party capability while hazards can injure explorers.
- **Heist** — progress must reach 100% while the Alert meter is kept under control.
- **Rescue** — locate and extract the target while surviving hostile guards.

Each turn records objective progress, the contributing hero, party HP, enemy HP or Alert where applicable, and the final completion score. Old failed contracts remain persistent world threats.

### Grand Contract overhaul
The annual three-guild Grand Contract now uses the same objective engine.

Each stage has a real objective run for every participating guild. Completion speed, remaining health and objective progress determine the stage score. One guild is eliminated, the remaining two contest the final stage, and every run can be replayed turn by turn.

### Guild relics
A new **Relic Challenge** phase occurs before the Grand Convergence.

There are:

- **20 Minor Relics**
- **3 Major Relics**

Relics belong to guilds, not individual fighters. They provide persistent combat/contract bonuses and guild Prestige. During Relic Challenge season, guilds can challenge an owner for a relic in a **4 vs 4 turn-based battle**. The winner owns the relic immediately.

If one guild controls all three Major Relics it becomes the **Soul Guild**. Soul Guild fighters receive maximum effective combat attributes plus major HP/damage/contract bonuses, and the guild's Power is treated as maximum until the major relics are split again.

The Relics screen provides the current treasury, owners, bonuses, Major Relic state and full challenge archive.

### Disputed territories and realm titles
The eight kingdoms now have two types of territory:

- permanent **core provinces**, which cannot be conquered;
- **32 disputed provinces**: 16 land and 16 sea.

At world creation every kingdom controls exactly **2 disputed land + 2 disputed sea provinces**. International wars target only these disputed territories. A victorious attacker transfers ownership of that province; the core kingdom remains intact.

Realm titles respond to territorial success:

- **Kingdom** — fewer than 8 disputed provinces
- **High Kingdom** — 8–16 disputed provinces
- **Empire** — 17+ disputed provinces

Title changes and province transfers are kept in permanent kingdom and province histories.

### Annual flow
The season is now:

**Opening → Spring → Summer → World Juniors → Autumn → Relic Challenges → Grand Convergence → Grand Contract → Year-End**

### Existing Chronicle systems retained
v0.7 preserves the previous Chronicle depth:

- eight kingdoms, 192 houses, 32 schools and eight guilds;
- permanent ruler lineages and family political history;
- fighter development paths and Power-by-age histories;
- uncapped lifetime fighter Fame;
- guild annual Prestige and season history;
- full tournament histories and records;
- rivalries, Hall of Legends and farewell seasons;
- fixed kingdom-specific 128×128 hero portrait pools;
- kingdom flags, family crests and school badges;
- three IndexedDB local save slots;
- mobile-first navigation and cross-linked profiles.

## Deployment

### GitHub Pages
The repository includes `.github/workflows/deploy-pages.yml`.

1. Push the project to GitHub.
2. In **Settings → Pages**, select **GitHub Actions** as the source.
3. Push to `main` or run the workflow manually.

`vite.config.ts` handles repository sub-paths and the build emits a SPA fallback.

### Vercel
`vercel.json` is included. Import the repository and use the normal Vite settings.

### Netlify
`netlify.toml` and `public/_redirects` are included.

## Persistence
The game uses three IndexedDB save slots. **Schema v7** migrates older worlds and adds:

- turn-based combat logs;
- contract objective types and turn histories;
- 23 guild relics and relic ownership;
- Relic Challenge history and Soul Guild state;
- 32 disputed land/sea provinces;
- permanent core provinces;
- Kingdom / High Kingdom / Empire title history.

## Design audit
See [`docs/DESIGN_AUDIT.md`](docs/DESIGN_AUDIT.md) for the original-design comparison and the implemented systems.

## Project structure

```text
src/
  app/              routing and layout
  components/       shared Chronicle UI + simulators
  data/             types, world seeds, relics, portrait registry
  engine/           deterministic simulation and combat systems
  persistence/      IndexedDB migration / saves
  screens/          entity, relic and showcase views
public/assets/
  flags/
  families/
  schools/
  portraits/
  monsters/
  artifacts/
```

## Core scale
- 8 kingdoms
- 192 persistent families
- 32 schools
- 8 guilds
- 23 guild relics
- 32 conquerable disputed provinces
- fixed 10-fighter guild cap
- five-year school careers
- uncapped cumulative fighter Fame
- yearly Relic Challenge, Grand Convergence and Grand Contract

## License
MIT — see `LICENSE`.
