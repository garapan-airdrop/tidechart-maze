# tidechart-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/garapan-airdrop/tidechart-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/garapan-airdrop/tidechart-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Tidechart — Chart the Flooded Reef.** You are the tide cartographer, sailing a little boat through three flooded coral-reef mazes (21×15, 27×19, 33×23) under fog of war. Ring the 3 golden tide bells in each depth to unlock the coral EXIT gate, while your parchment chart inks itself in as you sail — dead ends get a red X so the map itself warns you off. Every run is timed, step-counted and scored, with a charting combo multiplier for inking fresh water in a streak.

## How to play

- **WASD / arrow keys** sail; **click any water** to plot a dashed course there (BFS pathfinding).
- **Space** fires a sonar ping that inks a wide circle on the chart (8 s cooldown) — a tool for choosing your route.
- **P** pauses, **M** mutes, **R** restarts the run. Enter starts and continues.

## What's in the reef

- **Tide bells + EXIT gate** — the gate shows its lock count (0/3 → open) and throws a beacon of light through the fog.
- **Reef crabs** patrol the channels; a snap costs hull, +5 s and a tow back to harbour. Three hits breach the hull.
- **One-way currents** shove your boat downstream; **whirlpool twins** surface you across the reef.
- **Coral key + locked treasure vault** worth +500, hidden behind a pink door in a dead end.
- **The turning tide** — high tide makes currents fierce and crabs bold, with a warning banner first.
- Animated caustic water, raised coral walls with polyps and anemones, kelp, starfish, bubbles, bell shockwaves, screen shake, floating score text, and a fully synthesized WebAudio soundscape (bell partials, sonar, fanfare). No network requests; everything is procedural Canvas 2D in `game/`.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=jjqnkn84&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
