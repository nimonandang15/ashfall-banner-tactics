# ASHFALL BANNER — Turn-Based Tactics

[![Make the best turn-based tactics game](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nimonandang15/ashfall-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nimonandang15/ashfall-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Six ember-knights. Five valleys. One banner to raise again.

**ASHFALL BANNER** is an original turn-based tactics campaign: a banner-company
retakes ash-choked valleys from the Cinder Court, ford by ford and chapel by
chapel, until the banner stands on the Throne of Cinders itself.

## What's inside

- **5 hand-laid campaign maps** — Ember Ford, Salt Chapel, The Broken Aqueduct,
  Glasswood, Throne of Cinders — each 12×8 with its own objective: rout the
  enemy, seize the gold point, or fell the boss.
- **13 unit types** — 6 hero classes (Banneret, Ash Archer, Pyre Mage, Grove
  Warden, Lance Rider, Rune Smith) and 7 Cinder Court kinds, including 2
  bosses with enrage phases (Sister Vael, the Ashen Regent).
- **24 abilities** with cooldowns: Shield Wall, Rally, Ash Volley, Pinning
  Shot, Pyre Fireball, Ember Brand, Grove Mend, Root Snare, Lance Charge,
  Banner Sweep, Rune Ward, Shatter Blow, and the court's darker answers.
- **Initiative turn order** shown as a portrait strip: everyone acts once per
  round, fastest first. Move-then-act, blue movement flood-fill, red attack
  range, dashed path preview, and a **damage forecast** (hit %, damage, crit,
  counterattack, lethal) before you commit.
- **Terrain that changes the plan**: glasswood cover, cinder hills (+range,
  +damage), black water, burning ember ash, fast old roads, banner forts that
  mend you, fallen ruins, obsidian walls, seize points.
- **Status effects**: burn, poison, root, shields, rally — plus counterattacks
  and critical hits.
- **Enemy AI** that scores every reachable tile by expected damage, kill and
  focus bonuses, terrain safety and danger; bosses drop area abilities into
  clusters and enrage below half health.
- **Campaign layer**: XP and level-ups, a **relic draft** (choose 1 of 3 from a
  12-relic pool after each map), gold and a **field shop** (potions, whetstones,
  tonics, boots, plate), wounded heroes who start the next map hurt, three
  difficulties (Story / Standard / Ashen), tutorial hints, help and pause
  overlays, victory/defeat screens, and progress saved in `localStorage`.
- **Procedural everything**: painted canvas terrain, distinct silhouettes per
  class, particles, floating damage numbers, screen shake, drifting ash, and
  synthesized WebAudio sound with an ambient drone (mutable). No assets, no
  network, no build step.

## How to play

Open `game/index.html` in desktop Chrome (any static server works, e.g.
`python3 -m http.server -d game`). Pick a difficulty, raise the banner, and
command each hero on their turn:

1. Click a **blue tile** to move (terrain costs differ; roads are fast).
2. Click a **red enemy** to see the forecast, click again (or Enter) to strike.
   Clicking a distant enemy rides you into range first.
3. Use the ability bar (or keys **2** and **3**); area abilities preview in
   orange and confirm on a second click. Potions are key **5**.
4. End a hero's turn with **Wait** (Space) when the position is right.

Win each map by its objective. Between maps, draft a relic and spend gold.
Fallen heroes are carried off wounded — they fight the next map hurt, not dead.

## Controls

| Input | Action |
| --- | --- |
| Mouse click | Move, forecast/confirm attacks, aim abilities, press buttons |
| Mouse hover | Path preview, forecast, terrain and unit readout |
| Arrows / WASD | Move the cursor |
| Enter | Confirm forecast / activate cursor tile |
| Tab | Cycle cursor through heroes |
| Space | Wait (end this hero's turn) |
| 1 / 2 / 3 / 5 | Attack mode / ability 1 / ability 2 / potion |
| Esc | Cancel aiming |
| T | Toggle enemy threat range |
| H | Help overlay |
| P | Pause |
| M | Mute |

## Screenshots

Deterministic scenes of the game's own code, staged through `?shot=` modes:
`cover` (title over a mid-battle aqueduct), `battle` (archer selected, ranges
and forecast open), `ability` (fireball aimed at the enraged Regent), and
`relic` (victory and the relic draft).

## Structure

- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/data.js` — terrain, the 13 unit types, 24 abilities, relics, shop.
- `game/src/maps.js` — the five hand-laid valleys and their objectives.
- `game/src/engine.js` — rules: initiative, movement, forecasts, abilities,
  status effects, enemy AI, XP, relics, shop, save/load.
- `game/src/render.js` — all painting: tiles, silhouettes, overlays, screens.
- `game/src/input.js` — mouse and keyboard command.
- `game/src/audio.js` — synthesized WebAudio cues and the ash-wind drone.
- `game/src/main.js` — boot, frame loop, campaign flow, screenshot scenes.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
