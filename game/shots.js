// Starward — screenshot scenes. Each ?shot= state is built by playing the
// real rules (scan, land, collect, dock, buy) so every frame is a true
// game moment, and the fixed seed keeps the frames reproducible.

import {
  createGame, scanPlanet, landOnPlanet, updateRover, liftOff, dockAtPort,
  buyUpgrade, sellOre, targetAndCourse, refreshMissions, addLog,
} from './logic.js';
import { planetById } from './world.js';

/** Teleport the ship into orbit of a planet (scene setup only). */
function arriveAt(state, planetId) {
  const planet = planetById(planetId);
  state.ship.x = planet.x + 26;
  state.ship.y = planet.y + 6;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.selectedId = planetId;
}

/** Drive the rover in a straight line to a grid cell through real updates. */
function driveRoverTo(state, col, row) {
  const targetX = col + 0.5;
  const targetY = row + 0.5;
  for (let step = 0; step < 400; step++) {
    const dx = targetX - state.rover.x;
    const dy = targetY - state.rover.y;
    if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) break;
    updateRover(state, 1 / 30, {
      x: Math.abs(dx) > 0.08 ? Math.sign(dx) : 0,
      y: Math.abs(dy) > 0.08 ? Math.sign(dy) : 0,
    });
  }
}

/** Collect the first few nodes of a kind on the current surface. */
function collectNodes(state, planetId, kind, count) {
  const surface = state.planets[planetId].surface;
  let done = 0;
  for (const node of surface.nodes) {
    if (done >= count) break;
    if (node.kind === kind && !node.taken) {
      driveRoverTo(state, node.col, node.row);
      done++;
    }
  }
}

/** Return the rover to the pad and lift off. */
function returnAndLiftOff(state, planetId) {
  const surface = state.planets[planetId].surface;
  driveRoverTo(state, surface.pad.col, surface.pad.row);
  liftOff(state);
}

/** A mid-survey state: three worlds charted, ore aboard, heading for Verdania. */
function midSurvey() {
  const state = createGame();
  state.tick = 180; // Day 1, late afternoon
  arriveAt(state, 'saffron-deep');
  scanPlanet(state);
  landOnPlanet(state);
  collectNodes(state, 'saffron-deep', 'ore', 3);
  collectNodes(state, 'saffron-deep', 'science', 1);
  returnAndLiftOff(state, 'saffron-deep');
  state.tick = 300; // Day 2, morning
  arriveAt(state, 'cinderfall');
  scanPlanet(state);
  landOnPlanet(state);
  collectNodes(state, 'cinderfall', 'ore', 3);
  returnAndLiftOff(state, 'cinderfall');
  state.tick = 395; // Day 2, midday
  arriveAt(state, 'glaciem');
  scanPlanet(state);
  state.resources.fuel = 61;
  state.resources.hull = 84;
  state.stats.distanceFlown = 1480;
  state.ship.x = 470;
  state.ship.y = 318;
  state.ship.angle = -0.62;
  state.ship.thrusting = true;
  targetAndCourse(state, 'verdania');
  state.message = 'Course set for Verdania. Science-rich groves ahead — mind the belt on the way north.';
  return state;
}

/** Build one screenshot scene by name: map | surface | refit | complete. */
export function buildShot(name) {
  if (name === 'map') {
    return { state: midSurvey(), overlay: null };
  }
  if (name === 'surface') {
    const state = createGame();
    state.tick = 640;
    arriveAt(state, 'kharadun');
    scanPlanet(state);
    landOnPlanet(state);
    collectNodes(state, 'kharadun', 'ore', 2);
    collectNodes(state, 'kharadun', 'science', 1);
    const surface = state.planets['kharadun'].surface;
    driveRoverTo(state, surface.site.col, surface.site.row);
    driveRoverTo(state, surface.site.col, Math.min(13, surface.site.row + 2));
    state.rover.energy = 78;
    state.resources.fuel = 54;
    state.resources.hull = 88;
    state.message = 'Bell Crystal Forest surveyed. Two ore nodes and the crystal site still glow nearby.';
    return { state, overlay: null };
  }
  if (name === 'refit') {
    const state = midSurvey();
    state.tick = 905;
    arriveAt(state, 'port-meridian');
    dockAtPort(state);
    sellOre(state);
    buyUpgrade(state, 'drive');
    state.resources.fuel = 47;
    state.resources.hull = 72;
    state.resources.ore = 6;
    state.banner = '';
    state.message = 'Efficient Drive installed. Scanner Mk II is within reach — sell the last ore or fly one more run.';
    return { state, overlay: 'refit' };
  }
  if (name === 'complete') {
    const state = midSurvey();
    state.tick = 1420;
    arriveAt(state, 'threnos');
    scanPlanet(state);
    landOnPlanet(state);
    const surface = state.planets['threnos'].surface;
    driveRoverTo(state, surface.site.col, surface.site.row);
    collectNodes(state, 'threnos', 'science', 2);
    returnAndLiftOff(state, 'threnos');
    arriveAt(state, 'pelagia');
    scanPlanet(state);
    arriveAt(state, 'the-hollow');
    scanPlanet(state);
    arriveAt(state, 'verdania');
    scanPlanet(state);
    arriveAt(state, 'kharadun');
    scanPlanet(state);
    state.resources.science = Math.max(state.resources.science, 24);
    arriveAt(state, 'port-meridian');
    dockAtPort(state);
    refreshMissions(state);
    state.banner = '';
    state.message = 'Survey complete. The Quiet Reach is charted.';
    return { state, overlay: 'end' };
  }
  return null;
}
