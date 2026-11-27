# Citadels & Legions

A fantasy city-builder, real-time strategy and hero RPG in the browser. Build a city the races want to live in, turn its people into armies you equip yourself, and lead them with heroes into real-time battles with thousands of low-poly soldiers.

Made for tablets (landscape) and laptops. Not for phones. It can be installed to the home screen and played offline after the first visit.

- **Requirements and roadmap:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- **Fun and navigation review:** [docs/REVIEW.md](docs/REVIEW.md)
- **Play:** the `main` branch is published to GitHub Pages by `.github/workflows/deploy-pages.yml`.

## How to play

1. Pick a home city and a hero.
2. **City**: lay roads from the gate, then choose a building and tap a plot beside a road. Homes are per race; services nearby make a race move in (or leave). Check the People tab to see what each race is missing.
3. **Army** tab: recruit regiments from the people living in the city, upgrade their weapons and armour, hire more heroes at a Tavern.
4. **World**: tap your army, tap a ringed city, send it. Hold 9 cities or break every rival to win. Use Diplomacy to keep the others off your back.
5. **Battle**: place your regiments, then begin. Tap a regiment (or its card), tap ground to move or an enemy to attack. Use the hero's two abilities on the right. Or auto-resolve.

Controls: drag to pan, pinch or mouse wheel to zoom, two-finger twist or Q/E to rotate, WASD to move the camera, Space to pause.

## Development

```bash
npm install
npm run dev      # local play
npm run build    # typecheck + production build
```

```text
src/
  game/     data (races, buildings, units, heroes, map) and campaign rules
  battle/   battle simulation, 3D renderer and battle screen
  city/     3D city scene
  ui/       world map, city panels, camera and shared helpers
```

Built with React, TypeScript, Vite and three.js. MIT licensed.
