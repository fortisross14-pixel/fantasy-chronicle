# Fantasy Chronicle v0.6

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

## v0.6 — Chronicle Depth, Development & Heraldry

### Warrior development paths
Every fighter now receives a permanent development archetype when generated:

- **Young Warrior** — enters senior life near peak and declines earlier.
- **Wise Learner** — starts well below ceiling and peaks around age 30–32.
- **Steady Hand** — balanced mid-20s development.
- **Late Bloomer** — improves deep into the career.
- **Long Prime** — sustains near-peak seasons for longer.

The fighter Skills & Development tab shows the archetype, expected retirement, peak window, recorded yearly Power and forward curve. The same path is used by the simulation engine every year.

### More Chronicle history
- Fighter profiles now include **Rivals** and a visible Power-by-age history.
- Meaningful rivalries are generated from repeated tournament meetings and finals.
- **Hall of Legends** is now a first-class historical archive.
- Fighters can announce a **Farewell Season** before retirement.
- Schools now have Overview / Students / Alumni / History / Records, including annual Prestige and draft results.
- Family profiles now expose inter-house allies and rivalries, which also affect civil-war allegiance.

### Heraldry and portrait pools
- **8 kingdom flags**.
- **192 fixed family crests**.
- **32 fixed school badges**.
- Expanded fixed **128×128 kingdom-specific hero portrait pools**.
- Elite Epic/Legend/Generational fighters draw from the larger elite pool; lower rarities draw from a repeatable common pool.
- No runtime procedural portraits are used.

### GUI / navigation pass
- Persistent **Back** control in the top bar.
- Entity-aware breadcrumbs.
- Cross-links between fighters, families, schools, guilds and kingdoms.
- Flags, family crests and school badges are integrated into entity pages.
- Mobile navigation remains fixed and profile tabs become sticky on small screens.
- Additional Chronicle-styled gold/navy framing, cards and history tables.

## Deploying

### GitHub Pages
The repository includes `.github/workflows/deploy-pages.yml`.

1. Push the project to a GitHub repository.
2. In **Settings → Pages**, choose **GitHub Actions** as the source.
3. Push to `main` or manually run the **Deploy GitHub Pages** workflow.

`vite.config.ts` automatically uses the repository name as the Pages base path during GitHub Actions builds. A `404.html` fallback is created for client-side routes.

### Vercel
`vercel.json` is included. Import the repository into Vercel; framework detection can remain on Vite defaults.

### Netlify
`netlify.toml` and `public/_redirects` are included. Import the repository and deploy.

## Persistence
The game uses three local IndexedDB save slots. Schema v6 migrates older saves and adds:

- development path / variance / Power history;
- Hall of Legends state;
- family relationship matrices and crest references;
- school badges and annual school history;
- kingdom flag references;
- expanded fixed portrait mapping.

## Design audit
See [`docs/DESIGN_AUDIT.md`](docs/DESIGN_AUDIT.md) for the original-design comparison and which missing concepts were added in this pass.

## Project structure

```text
src/
  app/              routing and layout
  components/       shared Chronicle UI
  data/             types, seed world, portrait registry
  engine/           deterministic simulation systems
  persistence/      IndexedDB migration / saves
  screens/          entity and showcase views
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
- fixed 10-fighter guild cap
- five-year school careers
- uncapped cumulative fighter Fame
- yearly Kingdom Championships, World Juniors, Grand Convergence and Grand Contract
- frontier wars and family-driven civil wars

## License
MIT — see `LICENSE`.
