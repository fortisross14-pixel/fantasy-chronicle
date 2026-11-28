# Citadels & Legions

A fantasy city-builder with research, raids and real-time battles, in the browser. Grow one city through four ages in about 45 minutes, hold off savage raiders, and deal with your neighbours by trade or war.

Made for tablets (landscape) and laptops. Not for phones. It can be installed to the home screen and played offline after the first visit.

- **Requirements and roadmap:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- **Game design (ages, buildings, research, raids, missions, balance):** [docs/DESIGN.md](docs/DESIGN.md)
- **Fun and navigation review:** [docs/REVIEW.md](docs/REVIEW.md)
- **Changes from the gameplay audit:** [docs/AUDIT_RESPONSE.md](docs/AUDIT_RESPONSE.md)
- **Play:** the `main` branch is published to GitHub Pages by `.github/workflows/deploy-pages.yml`.

## How to play

1. Pick a save slot, a people, a map and a hero. You start with one people and the 1 v 1 maps; winning opens the rest.
2. **City**: lay roads from the gate, build homes, then wood, food and stone. Tap once to see where a building will stand, tap again to build. Keep an eye on workers in the People tab.
3. **Research**: tap the Town Hall to advance to the next age; other buildings teach their own improvements. The Research tab lists everything.
4. **Raids**: the skull timer in the top bar counts down to the next raid. Build watchtowers, walls and troops. Burn the lair on the World map to stop them.
5. **World**: take free towns for tribute and break every rival nation to win. A nation's army fights you in the field first; its guards then hold the walls. Worn regiments refill while resting in a town you hold.
6. **Battle**: place your regiments, then begin. Tap a regiment, then ground or an enemy.
7. **Legacy**: every finished game levels up the people you played, unlocking special buildings, units, extra heroes and rarer heroes for next time.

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
