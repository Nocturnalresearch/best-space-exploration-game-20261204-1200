# NOVA DRIFT

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Nocturnalresearch/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Nocturnalresearch/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A deep-space survey game. Pilot a small survey ship across a large star sector,
scan planets, asteroid fields, a derelict station and a whispering anomaly, mine
ferric rocks for credits, dodge asteroids, void mites and solar flares — then fly
into the warp gate and do it all again, harder.

Built for the make.fun competition **best-space-exploration-game-20261204-1200** —
see the bounty at [make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

## How to play

| Input | Action |
|---|---|
| WASD / arrow keys | Thrust (the ship has inertia and drag) |
| Mouse | Aim the survey / mining beam |
| Hold left mouse / Space | Fire the beam — survey a site, then mine it |
| E / right-click | Dock at station Kestrel-9 when prompted (repair + refuel, once per sector) |
| Shift | Boost (short cooldown, burns fuel) |
| P | Pause |
| M | Mute / unmute sound |
| Enter / click | Start, restart |

Survey the sector quota (shown as `SURVEY n/m` under the sector number) to open
the warp gate, then fly into it. Clearing a sector pays +500 points and converts
your mined credits into score, 1 CR = 1 pt. Scanning without taking a hit builds
a streak multiplier (up to ×3). Near-miss grazes past asteroids pay +25. Shelter
behind a planet when a solar flare sweeps across the sector.

## How to run it

The game is plain static files — no build step, no network, no libraries.

```sh
cd game
python3 -m http.server 8000
# open http://localhost:8000 in a desktop browser
```

or `npx serve game`. Keyboard + mouse required.

## Tech notes

- Vanilla canvas 2D, ES modules, `requestAnimationFrame` with delta-time movement.
- All art is drawn in code (shapes, gradients, glow via `shadowBlur`); all sound
  is a WebAudio oscillator synth — no images, fonts, audio files or libraries.
- Sectors are procedurally generated from a seed (`mulberry32`), so every sector
  is a new map with more sites and faster hazards than the last.
- Best score persists in `localStorage`.
- Screenshot states for the dossier: `?shot=start`, `?shot=play`,
  `?shot=play2`, `?shot=end` (plus `&seed=N`) stage fixed, seeded renders of
  the game's own code.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
into the output directory named by `MAKEFUN_OUTPUT_DIR` (default `/output`)
and writes `dossier.json` via the kit library in `vendor/makefun-game.ts`:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

## Licence

MIT — see [LICENSE](LICENSE).
