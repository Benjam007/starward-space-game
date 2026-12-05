# Starward — Survey of the Quiet Reach

![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Benjam007/starward-space-game/rank.svg)
![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Benjam007/starward-space-game/reward.svg)

A space exploration game built for make.fun's [best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Pilot the survey ship *Meridian* across the Quiet Reach: chart eight worlds
from orbit, land a rover to gather ore and science, recover the Threnos Key
from a ruin world, upgrade at Port Meridian, and bring twenty science home.
Fuel, hull damage, an asteroid belt and surface hazards stand in the way.

## Play

Serve `game/` with any static HTTP server, or run `node serve.ts` and open
http://localhost:8080. No network requests: every file the game loads is in
`game/`.

## Controls

- WASD / arrows — fly and drive; Shift boost; Space brake
- Mouse click — set a course or target a planet
- F — scan from orbit · L — land the rover · E — dock / lift off · R — refine ore
- On-screen buttons mirror every action

## What's inside

- Star map with 9 bodies: home station plus 8 worlds (desert, jungle,
  volcanic, ruin, ice, ocean, crystal, gas giant), an asteroid belt and a
  sector minimap
- Free flight with fuel burn and click-to-set courses; belt crossings damage
  the hull, so routes are decisions
- Orbit scanning that charts worlds and earns science
- Rover landings on seeded surfaces: ore and science nodes, hazard tiles,
  one special site per world
- Resources — fuel, hull, ore, science, credits — with emergency ore
  refining and a sell / refuel / repair economy
- Four refit upgrades: Efficient Drive, Reinforced Hull, Scanner Mk II,
  Cargo Bay
- Four chained missions ending in a win screen; hull loss and stranding
  lose the survey
- Discovery log with mission-clock timestamps, seeded deterministic start,
  procedural WebAudio sound

## Layout

- `game/` — the game: `index.html` plus ES modules (`world.js` sector and
  surfaces, `logic.js` rules, `render.js` canvas drawing, `ui.js` input and
  HUD, `audio.js` sound, `shots.js` screenshot scenes, `rng.js` seeded RNG)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts` (the kit's library, unchanged)
- `screenshots/` — four renders of the game itself; the first is the cover
- `serve.ts` — local static server for play-testing
