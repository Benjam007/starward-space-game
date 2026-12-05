// Starward — game rules. Pure state transitions with no DOM access, so the
// same logic drives live play, the screenshot scenes and the node test.

import { mulberry32, clamp, distance } from './rng.js';
import { PLANETS, MISSIONS, UPGRADES, SECTOR, BELT, SURFACE, generateSurface, planetById } from './world.js';

export const ORBIT_RANGE = 46;      // map units: close enough to scan or land
export const DOCK_RANGE = 40;       // map units: close enough to dock
export const SHIP_SPEED = 150;      // map units per second at full thrust
export const FUEL_PER_UNIT = 0.055; // fuel burned per map unit travelled
export const START_SEED = 20261204;

/** Create a fresh survey at Port Meridian. Deterministic for a given seed. */
export function createGame(seed = START_SEED) {
  const home = planetById('port-meridian');
  const state = {
    mode: 'map', // map | surface | refit | won | lost
    tick: 0,
    rng: mulberry32(seed),
    ship: { x: home.x + 34, y: home.y - 10, vx: 0, vy: 0, angle: -0.5, thrusting: false },
    course: null,
    selectedId: 'saffron-deep',
    currentPlanetId: null,
    rover: { x: 0, y: 0, energy: 100 },
    resources: { fuel: 100, ore: 0, science: 0, credits: 40, hull: 100 },
    maxHull: 100,
    oreCap: 40,
    upgrades: { drive: false, hull: false, scanner: false, cargo: false },
    planets: {},
    missions: MISSIONS.map((m) => ({ ...m, done: false, progress: 0 })),
    log: [],
    stats: { scans: 0, landings: 0, nodesCollected: 0, oreGathered: 0, distanceFlown: 0, beltHits: 0 },
    message: 'Survey started at Port Meridian. Chart three worlds to begin.',
    banner: '',
    bannerUntil: 0,
  };
  for (const planet of PLANETS) {
    state.planets[planet.id] = {
      charted: false, landed: false, siteFound: false,
      surface: planet.landable ? generateSurface(planet) : null,
    };
  }
  addLog(state, 'Survey <b>Meridian</b> departs Port Meridian with full tanks. The Quiet Reach awaits.', 'good');
  addLog(state, 'Mission board: chart 3 worlds, gather 12 ore, recover the Threnos Key, bring 20 science home.');
  return state;
}

/** Mission clock label, e.g. "Day 2 · 07:40". One game day = 240 seconds. */
export function clockLabel(state) {
  const daySeconds = 240;
  const day = Math.floor(state.tick / daySeconds) + 1;
  const within = state.tick % daySeconds;
  const hours = Math.floor((within / daySeconds) * 24);
  const minutes = Math.floor(((within / daySeconds) * 24 - hours) * 60);
  return 'Day ' + day + ' · ' + String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0');
}

/** Append a discovery-log entry stamped with the mission clock. */
export function addLog(state, html, kind = '') {
  state.log.push({ when: clockLabel(state), html, kind });
  if (state.log.length > 60) state.log.shift();
}

/** Show a transient banner over the stage. */
export function showBanner(state, text, seconds = 2.6) {
  state.banner = text;
  state.bannerUntil = state.tick + seconds;
}

/** Fuel efficiency factor after upgrades (Efficient Drive saves 35%). */
export function fuelFactor(state) {
  return state.upgrades.drive ? 0.65 : 1;
}

/** The planet nearest the ship, with its distance. */
export function nearestPlanet(state) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of PLANETS) {
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDist) { bestDist = d; best = planet; }
  }
  return { planet: best, dist: bestDist };
}

/** The planet the player is currently targeting (selected, else nearest). */
export function targetPlanet(state) {
  return planetById(state.selectedId) ?? nearestPlanet(state).planet;
}

/** Set a course to a map point; the ship will fly there automatically. */
export function setCourse(state, x, y) {
  state.course = { x: clamp(x, 8, SECTOR.width - 8), y: clamp(y, 8, SECTOR.height - 8) };
}

/** Select a planet and lay in a course to its orbit. */
export function targetAndCourse(state, planetId) {
  const planet = planetById(planetId);
  if (!planet) return;
  state.selectedId = planetId;
  setCourse(state, planet.x, planet.y);
  state.message = 'Course set for ' + planet.name + '. Fuel estimate ' +
    Math.ceil(courseFuelCost(state, planet.x, planet.y)) + '.';
}

/** Fuel needed to fly from the ship to a point. */
export function courseFuelCost(state, x, y) {
  return distance(state.ship.x, state.ship.y, x, y) * FUEL_PER_UNIT * fuelFactor(state);
}

/**
 * Advance ship flight by dt seconds. Input is {x, y, boost, brake} with
 * x/y in -1..1 from the keyboard; without keys the ship follows its course.
 */
export function updateShip(state, dt, input) {
  if (state.mode !== 'map') return;
  const ship = state.ship;
  let ax = input.x;
  let ay = input.y;
  if (ax === 0 && ay === 0 && state.course) {
    const dx = state.course.x - ship.x;
    const dy = state.course.y - ship.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 6) {
      state.course = null;
      ship.vx = 0; ship.vy = 0;
    } else {
      ax = dx / d; ay = dy / d;
    }
  }
  const speed = SHIP_SPEED * (input.boost ? 1.7 : 1);
  ship.thrusting = (ax !== 0 || ay !== 0) && state.resources.fuel > 0;
  if (ship.thrusting) {
    ship.vx = ax * speed;
    ship.vy = ay * speed;
    ship.angle = Math.atan2(ay, ax);
  } else if (input.brake || state.resources.fuel <= 0) {
    ship.vx = 0; ship.vy = 0;
  } else {
    ship.vx *= 0.92; ship.vy *= 0.92;
  }
  const stepX = ship.vx * dt;
  const stepY = ship.vy * dt;
  const travelled = Math.sqrt(stepX * stepX + stepY * stepY);
  if (travelled > 0 && state.resources.fuel > 0) {
    const burn = travelled * FUEL_PER_UNIT * fuelFactor(state) * (input.boost ? 1.6 : 1);
    state.resources.fuel = Math.max(0, state.resources.fuel - burn);
    state.stats.distanceFlown += travelled;
    ship.x = clamp(ship.x + stepX, 10, SECTOR.width - 10);
    ship.y = clamp(ship.y + stepY, 10, SECTOR.height - 10);
    checkBeltHazard(state, dt);
  }
  checkStranded(state);
}

/** Crossing the asteroid belt risks hull damage, worse at boost speed. */
function checkBeltHazard(state, dt) {
  const { y } = state.ship;
  if (y < BELT.yTop || y > BELT.yBottom) return;
  if (state.rng() < dt * 0.16) {
    const damage = 3 + Math.floor(state.rng() * 5);
    state.resources.hull = Math.max(0, state.resources.hull - damage);
    state.stats.beltHits++;
    addLog(state, 'Asteroid strike in the belt — hull <b>-' + damage + '</b>.', 'bad');
    state.message = 'Asteroid strike! Hull at ' + Math.round(state.resources.hull) + '.';
    checkHull(state);
  }
}

/** The survey ends if the hull fails. */
function checkHull(state) {
  if (state.resources.hull <= 0 && state.mode !== 'lost') {
    state.mode = 'lost';
    addLog(state, 'The Meridian breaks up. The Quiet Reach keeps its secrets — this time.', 'bad');
  }
}

/** Stranded: no fuel, nothing to refine, and no port in reach. */
function checkStranded(state) {
  if (state.mode !== 'map') return;
  const { planet, dist } = nearestPlanet(state);
  const atPort = planet.id === 'port-meridian' && dist <= DOCK_RANGE;
  if (state.resources.fuel <= 0 && state.resources.ore < 4 && !atPort) {
    state.mode = 'lost';
    addLog(state, 'Tanks dry and nothing left to refine. The Meridian drifts, silent.', 'bad');
  }
}

/** Scan the nearest world from orbit: charts it and earns science. */
export function scanPlanet(state) {
  const { planet, dist } = nearestPlanet(state);
  if (dist > ORBIT_RANGE) {
    state.message = 'Too far to scan. Fly within orbit range of a world first.';
    return false;
  }
  if (planet.id === 'port-meridian') {
    state.message = 'Port Meridian needs no charting — dock with E to refit.';
    return false;
  }
  const record = state.planets[planet.id];
  if (record.charted) {
    state.message = planet.name + ' is already charted.';
    return false;
  }
  record.charted = true;
  state.stats.scans++;
  const base = planet.scienceYield + 2;
  const gained = state.upgrades.scanner ? Math.round(base * 1.5) : base;
  state.resources.science += gained;
  state.selectedId = planet.id;
  addLog(state, 'Charted <b>' + planet.name + '</b> (' + planet.kind + ') — +' + gained + ' science. ' +
    (planet.landable ? 'Landing sites marked.' : 'Orbit survey only.'), 'good');
  state.message = planet.name + ' charted. +' + gained + ' science.';
  showBanner(state, planet.name + ' charted  ·  +' + gained + ' science');
  refreshMissions(state);
  return true;
}

/** Land the rover on the nearest landable world. */
export function landOnPlanet(state) {
  const { planet, dist } = nearestPlanet(state);
  if (dist > ORBIT_RANGE) {
    state.message = 'Too far to land. Enter orbit range first.';
    return false;
  }
  if (!planet.landable) {
    state.message = planet.id === 'port-meridian'
      ? 'Port Meridian is a station — dock with E instead.'
      : 'The Hollow has no surface. Scan it from orbit.';
    return false;
  }
  state.mode = 'surface';
  state.currentPlanetId = planet.id;
  state.selectedId = planet.id;
  const surface = state.planets[planet.id].surface;
  state.rover = { x: surface.pad.col + 0.5, y: surface.pad.row + 0.5, energy: 100 };
  state.planets[planet.id].landed = true;
  state.stats.landings++;
  addLog(state, 'Rover down on <b>' + planet.name + '</b>. ' + planet.site + ' somewhere on the surface.', 'good');
  state.message = 'Rover deployed on ' + planet.name + '. Drive over glowing nodes to collect.';
  showBanner(state, 'Touchdown — ' + planet.name);
  return true;
}

/** Drive the rover by dt seconds; collects nodes and suffers hazards. */
export function updateRover(state, dt, input) {
  if (state.mode !== 'surface') return;
  const rover = state.rover;
  const speed = 4.6; // grid cells per second
  rover.x = clamp(rover.x + input.x * speed * dt, 0.4, SURFACE.cols - 0.4);
  rover.y = clamp(rover.y + input.y * speed * dt, 0.4, SURFACE.rows - 0.4);
  const planet = planetById(state.currentPlanetId);
  const surface = state.planets[planet.id].surface;
  const col = Math.floor(rover.x);
  const row = Math.floor(rover.y);
  // Collect nodes under the rover.
  for (const node of surface.nodes) {
    if (!node.taken && node.col === col && node.row === row) collectNode(state, planet, node);
  }
  // Reach the special site.
  if (!surface.site.visited && surface.site.col === col && surface.site.row === row) {
    visitSite(state, planet, surface.site);
  }
  // Hazard tiles drain rover energy, then hull.
  const onHazard = surface.hazards.some((h) => h.col === col && h.row === row);
  if (onHazard) {
    rover.energy -= dt * 14;
    if (rover.energy <= 0) {
      rover.energy = 0;
      state.resources.hull = Math.max(0, state.resources.hull - dt * 4);
      checkHull(state);
    }
  } else if (col === surface.pad.col && row === surface.pad.row) {
    rover.energy = Math.min(100, rover.energy + dt * 30);
  }
}

/** Pick up one resource node. */
function collectNode(state, planet, node) {
  if (node.kind === 'ore') {
    const room = state.oreCap - state.resources.ore;
    if (room <= 0) {
      state.message = 'Ore hold full (' + state.oreCap + '). Sell at Port Meridian or buy a Cargo Bay.';
      return;
    }
    const taken = Math.min(node.amount, room);
    state.resources.ore += taken;
    state.stats.oreGathered += taken;
    node.taken = true;
    state.stats.nodesCollected++;
    state.message = '+' + taken + ' ore from ' + planet.name + '. Hold: ' + state.resources.ore + '/' + state.oreCap + '.';
  } else {
    state.resources.science += node.amount;
    node.taken = true;
    state.stats.nodesCollected++;
    state.message = '+' + node.amount + ' science sample on ' + planet.name + '.';
  }
  refreshMissions(state);
}

/** Reach a planet's special site: science, lore, and on Threnos the Key. */
function visitSite(state, planet, site) {
  site.visited = true;
  state.planets[planet.id].siteFound = true;
  if (planet.id === 'threnos') {
    state.resources.science += 6;
    addLog(state, 'The <b>Ruin of Threnos</b>: a door of black glass, and inside it the <b>Threnos Key</b>. +6 science.', 'good');
    state.message = 'The Threnos Key is yours. Bring 20 science home to finish the survey.';
    showBanner(state, 'Threnos Key recovered');
  } else {
    const bonus = 4;
    state.resources.science += bonus;
    addLog(state, 'Found <b>' + site.name + '</b> on ' + planet.name + ' — +' + bonus + ' science.', 'good');
    state.message = site.name + ' surveyed. +' + bonus + ' science.';
    showBanner(state, site.name + '  ·  +' + bonus + ' science');
  }
  refreshMissions(state);
}

/** Lift off from the landing pad back to the star map. */
export function liftOff(state) {
  if (state.mode !== 'surface') return false;
  const planet = planetById(state.currentPlanetId);
  const surface = state.planets[planet.id].surface;
  const col = Math.floor(state.rover.x);
  const row = Math.floor(state.rover.y);
  if (col !== surface.pad.col || row !== surface.pad.row) {
    state.message = 'Return to the landing pad (the ship) to lift off.';
    return false;
  }
  state.mode = 'map';
  state.currentPlanetId = null;
  state.ship.x = planet.x + planet.radius + 16;
  state.ship.y = planet.y + 8;
  state.ship.vx = 0; state.ship.vy = 0;
  addLog(state, 'Rover recovered. The Meridian leaves ' + planet.name + ' orbit.');
  state.message = 'Back in orbit over ' + planet.name + '.';
  return true;
}

/** Dock at Port Meridian: opens the refit bay and may complete the survey. */
export function dockAtPort(state) {
  const { planet, dist } = nearestPlanet(state);
  if (planet.id !== 'port-meridian' || dist > DOCK_RANGE) {
    state.message = 'Fly to Port Meridian to dock.';
    return false;
  }
  state.mode = 'refit';
  state.course = null;
  addLog(state, 'Docked at <b>Port Meridian</b>. Refit bay open.', 'good');
  state.message = 'Docked. Sell ore, refuel, repair, upgrade — then undock.';
  refreshMissions(state);
  return true;
}

/** Leave the refit bay and return to the map. */
export function undock(state) {
  if (state.mode !== 'refit') return;
  state.mode = 'map';
  state.message = 'Undocked. The Reach is yours.';
}

/** Sell all ore at the port rate of 6 credits each. */
export function sellOre(state) {
  if (state.mode !== 'refit') return false;
  const amount = state.resources.ore;
  if (amount <= 0) { state.message = 'No ore to sell.'; return false; }
  state.resources.credits += amount * 6;
  state.resources.ore = 0;
  addLog(state, 'Sold ' + amount + ' ore for <b>' + amount * 6 + ' credits</b>.', 'good');
  state.message = 'Sold ' + amount + ' ore for ' + amount * 6 + ' credits.';
  return true;
}

/** Refuel to full at 1 credit per unit. */
export function refuel(state) {
  if (state.mode !== 'refit') return false;
  const need = Math.ceil(100 - state.resources.fuel);
  if (need <= 0) { state.message = 'Tanks already full.'; return false; }
  const bought = Math.min(need, state.resources.credits);
  if (bought <= 0) { state.message = 'No credits for fuel. Sell ore first.'; return false; }
  state.resources.credits -= bought;
  state.resources.fuel += bought;
  state.message = 'Refuelled +' + bought + ' for ' + bought + ' credits.';
  return true;
}

/** Repair hull at 1 credit per point. */
export function repair(state) {
  if (state.mode !== 'refit') return false;
  const need = Math.ceil(state.maxHull - state.resources.hull);
  if (need <= 0) { state.message = 'Hull already sound.'; return false; }
  const bought = Math.min(need, state.resources.credits);
  if (bought <= 0) { state.message = 'No credits for repairs. Sell ore first.'; return false; }
  state.resources.credits -= bought;
  state.resources.hull += bought;
  state.message = 'Repaired +' + bought + ' hull for ' + bought + ' credits.';
  return true;
}

/** Buy one refit upgrade by id. */
export function buyUpgrade(state, upgradeId) {
  if (state.mode !== 'refit') return false;
  const upgrade = UPGRADES.find((u) => u.id === upgradeId);
  if (!upgrade || state.upgrades[upgradeId]) return false;
  if (state.resources.credits < upgrade.cost) {
    state.message = upgrade.name + ' costs ' + upgrade.cost + ' credits — sell ore to raise funds.';
    return false;
  }
  state.resources.credits -= upgrade.cost;
  state.upgrades[upgradeId] = true;
  if (upgradeId === 'hull') {
    state.maxHull = 150;
    state.resources.hull = Math.min(150, state.resources.hull + 40);
  }
  if (upgradeId === 'cargo') state.oreCap = 80;
  addLog(state, 'Refit complete: <b>' + upgrade.name + '</b> installed.', 'good');
  state.message = upgrade.name + ' installed.';
  return true;
}

/** Emergency refine: 4 ore become 12 fuel, anywhere. */
export function refineOre(state) {
  if (state.resources.ore < 4) {
    state.message = 'Refining needs 4 ore. Gather more with the rover.';
    return false;
  }
  if (state.resources.fuel >= 100) {
    state.message = 'Tanks already full — no need to refine.';
    return false;
  }
  state.resources.ore -= 4;
  state.resources.fuel = Math.min(100, state.resources.fuel + 12);
  state.message = 'Refined 4 ore into 12 fuel. Fuel now ' + Math.round(state.resources.fuel) + '.';
  return true;
}

/** Recompute mission progress; pay rewards and detect the win. */
export function refreshMissions(state) {
  const charted = PLANETS.filter((p) => state.planets[p.id].charted).length;
  const values = {
    'chart-three': charted,
    'gather-ore': state.stats.oreGathered,
    'threnos-key': state.planets['threnos'].siteFound ? 1 : 0,
    'bring-science': state.resources.science,
  };
  for (const mission of state.missions) {
    mission.progress = Math.min(values[mission.id] ?? 0, mission.target);
    if (!mission.done && values[mission.id] >= mission.target) {
      if (mission.id === 'bring-science') {
        // The final mission completes only when docked at Port Meridian.
        if (state.mode !== 'refit') continue;
        mission.done = true;
        state.mode = 'won';
        addLog(state, '<b>Survey complete.</b> Twenty science delivered, the Threnos Key in the vault, the Reach charted. The Meridian comes home.', 'good');
        showBanner(state, 'Survey complete', 6);
      } else {
        mission.done = true;
        state.resources.credits += mission.reward;
        addLog(state, 'Mission complete: <b>' + mission.title + '</b> — +' + mission.reward + ' credits.', 'good');
        showBanner(state, 'Mission complete: ' + mission.title);
        state.message = 'Mission complete: ' + mission.title + ' (+' + mission.reward + ' credits).';
      }
    }
  }
}

/** Worlds charted so far (0..8). */
export function chartedCount(state) {
  return PLANETS.filter((p) => state.planets[p.id].charted).length;
}

/** Advance the mission clock; called once per frame with dt seconds. */
export function advanceClock(state, dt) {
  state.tick += dt;
  if (state.banner && state.tick > state.bannerUntil) state.banner = '';
}
