# Citadels & Legions

Build a castle worth defending. A castle builder and tower defence in 3D, in the browser: raise walls and towers by day, hold them by night, and beat the monster that comes on the last one. A short lesson in a blossom valley (castle 0), then ten lands, each opened by winning the one before.

Made for tablets (landscape) and laptops. Not for phones. **Install** on the home page gives it its own icon and window (Chrome, Edge); it plays offline after the first visit.

- **Play:** the `main` branch is published to GitHub Pages by `.github/workflows/deploy-pages.yml`.
- **How the game works, in numbers:** [docs/DESIGN.md](docs/DESIGN.md)
- **Pictures that could still be added:** [docs/ART_PROMPTS.md](docs/ART_PROMPTS.md)
- **The first game of this name** (a city builder with a world map): its notes and icons are in [docs/first-game](docs/first-game).

## How to play

1. **Day.** Woodcutters first, among trees. Then a quarry on grey rock and a mine on a gold seam. Houses bring people, and every workplace needs them.
2. **Look.** Press the eye. Red ground is watched by nobody, and arrows show the way they will come tonight. "Weakest point" takes you there.
3. **Build.** Walls go wherever you draw them and climb the hills. A gate goes into a wall; a tower can stand on a corner or alone.
4. **Night.** Place your soldiers, use your powers, and watch the roads. What falls can be rebuilt in the morning.
5. **The last night** brings the lord of that land. Win and the castle is yours to go on building, and new things are open for the next one.
6. **Splendour.** Gardens, statues, stone and roofs make it beautiful. Enough of it is worth a crown. The camera button takes the picture.

Laptop: left click chooses, left drag frames several squads (Shift adds, G takes all), right click sends them, right drag or WASD moves the view, wheel zooms, Q E or middle drag turns. Tablet: drag to move, pinch to zoom, twist to turn, tap a flag and then the ground. Keys: Space pause, 1 2 3 speed, Tab scouts, F picture, R turn a building, U raise a level, Z X C V B powers.

## Development

```bash
npm install
npm run dev                 # play it here
npm test                    # the rules, without a screen
npm run balance -- 4 0.7    # a robot plays castle 4 with middling skill
npm run build               # types and production build
```

```text
src/
  game/     rules (sim), bosses, prices and levels (data), what is drawn when (view), input and time (play), saves (store)
  castle/   the building kit: stone, roofs, walls, towers, keeps, houses, all made by code
  world/    land, water, sky, trees, light, picture quality
  units/    soldiers and monsters
  ui/       screens, sound
tools/      textures (scans, painted), models, robot player, checks
```

Built with React, TypeScript, Vite and three.js. MIT licensed. Soldiers are built from the owner's `3d-assets` library; buildings, monsters, music and sounds were made for this game. Stone, roofs, wood and ground come from photo scans by [Poly Haven](https://polyhaven.com) (CC0), prepared with `tools/scans.py`.
