// Starward — browser shell: canvas loop, keyboard and mouse input, HUD
// updates and overlay panels. Game rules live in logic.js; drawing in
// render.js; this file only connects them to the page.

import {
  createGame, updateShip, updateRover, advanceClock, clockLabel,
  scanPlanet, landOnPlanet, liftOff, dockAtPort, undock, sellOre, refuel,
  repair, buyUpgrade, refineOre, setCourse, targetAndCourse,
  nearestPlanet, targetPlanet, courseFuelCost, chartedCount,
  ORBIT_RANGE, DOCK_RANGE,
} from './logic.js';
import { PLANETS, UPGRADES, SECTOR } from './world.js';
import { drawMap, drawSurface, drawMinimap } from './render.js';
import { buildShot } from './shots.js';
import { sfx, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const els = {};
for (const id of [
  'missionPill', 'howtoBtn', 'soundBtn', 'restartBtn', 'stageBanner',
  'refitPanel', 'refitCredits', 'upgradeList', 'sellBtn', 'refuelBtn',
  'repairBtn', 'undockBtn', 'endPanel', 'endTitle', 'endText', 'endStats',
  'againBtn', 'howtoPanel', 'howtoClose', 'clockLabel', 'resFuel', 'resHull',
  'resOre', 'resSci', 'resCred', 'resChart', 'barFuel', 'barHull', 'barOre',
  'barSci', 'barCred', 'barChart', 'upgradeStrip', 'targetName', 'targetDist',
  'targetInfo', 'courseBtn', 'scanBtn', 'landBtn', 'dockBtn', 'refineBtn',
  'message', 'missionCount', 'missionList', 'logCount', 'logList',
]) els[id] = document.getElementById(id);

let state = createGame();
let frozen = false; // screenshot scenes render one fixed frame
const keys = new Set();
let lastTime = performance.now();
let lastLogLength = -1;
let lastMissionKey = '';
let lastUpgradeKey = '';

/** Resize the canvas backing store to its displayed size (crisp on hidpi). */
function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(640, Math.round(rect.width * dpr));
  canvas.height = Math.max(320, Math.round(rect.height * dpr));
}
window.addEventListener('resize', fitCanvas);

/** Keyboard state as a movement vector plus modifiers. */
function readInput() {
  const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  return { x, y, boost: keys.has('shift'), brake: keys.has(' ') };
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key);
  if (frozen) return;
  if (key === 'f') doScan();
  if (key === 'l') doLand();
  if (key === 'e') doInteract();
  if (key === 'r') { if (refineOre(state)) sfx.collect(); }
  if (key === 'm') toggleSound();
  if (key === '?') toggleHowto();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

/** Mouse: click a planet to target it, click space to set a course. */
canvas.addEventListener('click', (event) => {
  if (frozen || state.mode !== 'map') return;
  const rect = canvas.getBoundingClientRect();
  const mx = ((event.clientX - rect.left) / rect.width) * SECTOR.width;
  const my = ((event.clientY - rect.top) / rect.height) * SECTOR.height;
  let clicked = null;
  for (const planet of PLANETS) {
    const dx = mx - planet.x;
    const dy = my - planet.y;
    if (Math.sqrt(dx * dx + dy * dy) < planet.radius + 22) { clicked = planet; break; }
  }
  if (clicked) {
    targetAndCourse(state, clicked.id);
  } else {
    setCourse(state, mx, my);
    state.message = 'Course set. Fuel estimate ' + Math.ceil(courseFuelCost(state, mx, my)) + '.';
  }
});

/** Scan action with sound feedback. */
function doScan() {
  if (state.mode === 'map' && scanPlanet(state)) sfx.scan();
}

/** Land action with sound feedback. */
function doLand() {
  if (state.mode === 'map' && landOnPlanet(state)) sfx.land();
}

/** Context interact: dock at the port, or lift off from the pad. */
function doInteract() {
  if (state.mode === 'surface') { if (liftOff(state)) sfx.land(); }
  else if (state.mode === 'map') { if (dockAtPort(state)) sfx.dock(); }
  else if (state.mode === 'refit') undock(state);
}

function toggleHowto() {
  els.howtoPanel.hidden = !els.howtoPanel.hidden;
}
function toggleSound() {
  const muted = toggleMute();
  els.soundBtn.textContent = muted ? 'Sound: off' : 'Sound: on';
}
function restart() {
  state = createGame();
  lastLogLength = -1;
  lastMissionKey = '';
  els.endPanel.hidden = true;
  els.refitPanel.hidden = true;
}

els.scanBtn.addEventListener('click', doScan);
els.landBtn.addEventListener('click', doLand);
els.dockBtn.addEventListener('click', doInteract);
els.refineBtn.addEventListener('click', () => { if (refineOre(state)) sfx.collect(); });
els.courseBtn.addEventListener('click', () => {
  const target = targetPlanet(state);
  if (target) targetAndCourse(state, target.id);
});
els.sellBtn.addEventListener('click', () => { if (sellOre(state)) sfx.buy(); });
els.refuelBtn.addEventListener('click', () => { if (refuel(state)) sfx.buy(); });
els.repairBtn.addEventListener('click', () => { if (repair(state)) sfx.buy(); });
els.undockBtn.addEventListener('click', () => undock(state));
els.howtoBtn.addEventListener('click', toggleHowto);
els.howtoClose.addEventListener('click', toggleHowto);
els.soundBtn.addEventListener('click', toggleSound);
els.restartBtn.addEventListener('click', restart);
els.againBtn.addEventListener('click', restart);

/** Build the refit upgrade rows once; update prices and states per frame. */
function renderUpgrades() {
  els.upgradeList.innerHTML = '';
  for (const upgrade of UPGRADES) {
    const row = document.createElement('div');
    row.className = 'upgrade-row' + (state.upgrades[upgrade.id] ? ' owned' : '');
    const text = document.createElement('div');
    text.innerHTML = '<div class="u-name">' + upgrade.name + '</div><div class="u-desc">' + upgrade.desc + '</div>';
    row.appendChild(text);
    if (state.upgrades[upgrade.id]) {
      const owned = document.createElement('span');
      owned.className = 'u-owned';
      owned.textContent = 'INSTALLED ✓';
      row.appendChild(owned);
    } else {
      const btn = document.createElement('button');
      btn.className = 'btn u-buy';
      btn.type = 'button';
      btn.textContent = 'Buy · ' + upgrade.cost + ' cr';
      btn.disabled = state.resources.credits < upgrade.cost;
      btn.addEventListener('click', () => { if (buyUpgrade(state, upgrade.id)) sfx.buy(); renderUpgrades(); });
      row.appendChild(btn);
    }
    els.upgradeList.appendChild(row);
  }
}

/** Refresh every HUD figure, panel and button state from game state. */
function refreshHud() {
  const r = state.resources;
  els.clockLabel.textContent = clockLabel(state);
  els.resFuel.textContent = Math.round(r.fuel);
  els.resHull.textContent = Math.round(r.hull) + ' / ' + state.maxHull;
  els.resOre.textContent = r.ore + ' / ' + state.oreCap;
  els.resSci.textContent = r.science;
  els.resCred.textContent = r.credits;
  els.resChart.textContent = chartedCount(state) + ' / 8';
  els.barFuel.style.width = r.fuel + '%';
  els.barHull.style.width = (r.hull / state.maxHull) * 100 + '%';
  els.barOre.style.width = (r.ore / state.oreCap) * 100 + '%';
  els.barSci.style.width = Math.min(100, (r.science / 20) * 100) + '%';
  els.barCred.style.width = Math.min(100, (r.credits / 200) * 100) + '%';
  els.barChart.style.width = (chartedCount(state) / 8) * 100 + '%';

  const owned = UPGRADES.filter((u) => state.upgrades[u.id]);
  els.upgradeStrip.innerHTML = owned.length
    ? owned.map((u) => '<span class="upgrade-chip">' + u.name + ' ✓</span>').join('')
    : '<span class="upgrade-chip none">No upgrades yet — dock at Port Meridian</span>';

  const target = targetPlanet(state);
  const near = nearestPlanet(state);
  if (target) {
    const record = state.planets[target.id];
    const dist = Math.round(Math.sqrt((state.ship.x - target.x) ** 2 + (state.ship.y - target.y) ** 2));
    els.targetName.textContent = target.name + (record.charted ? ' ✓' : '');
    els.targetDist.textContent = state.mode === 'surface' ? 'on surface' : dist + ' units';
    els.targetInfo.textContent = target.blurb + ' Site: ' + target.site + '.' +
      (target.landable ? ' Ore ' + target.oreYield + ' · science ' + target.scienceYield + ' · hazard: ' + target.hazard + '.' : '');
    els.scanBtn.disabled = !(state.mode === 'map' && near.planet.id === target.id && near.dist <= ORBIT_RANGE && !record.charted && target.id !== 'port-meridian');
    els.landBtn.disabled = !(state.mode === 'map' && near.planet.id === target.id && near.dist <= ORBIT_RANGE && target.landable);
    els.dockBtn.textContent = state.mode === 'surface' ? 'Lift off (E)' : 'Dock (E)';
    els.dockBtn.disabled = !(
      (state.mode === 'surface') ||
      (state.mode === 'map' && near.planet.id === 'port-meridian' && near.dist <= DOCK_RANGE)
    );
    els.courseBtn.disabled = state.mode !== 'map';
    els.refineBtn.disabled = r.ore < 4 || r.fuel >= 100;
  }
  els.message.textContent = state.message;

  const doneCount = state.missions.filter((m) => m.done).length;
  els.missionPill.textContent = state.mode === 'won' ? 'Survey complete' : 'Mission ' + Math.min(4, doneCount + 1) + ' of 4';
  els.missionCount.textContent = doneCount + ' / 4 done';
  const missionKey = state.missions.map((m) => (m.done ? '1' : '0') + m.progress).join('|');
  if (missionKey !== lastMissionKey) {
    lastMissionKey = missionKey;
    els.missionList.innerHTML = state.missions.map((m) =>
      '<li class="' + (m.done ? 'done' : '') + '"><span class="m-top"><span class="box">' + (m.done ? '✓' : '○') + '</span>' +
      '<b>' + m.title + '</b><span class="prog">' + m.progress + '/' + m.target + '</span></span>' +
      '<span class="m-detail">' + m.detail + '</span></li>').join('');
  }

  if (state.log.length !== lastLogLength) {
    lastLogLength = state.log.length;
    els.logCount.textContent = state.log.length + ' entries';
    els.logList.innerHTML = state.log.slice(-6).reverse().map((entry) =>
      '<li class="' + entry.kind + '"><span class="when">' + entry.when + '</span>' + entry.html + '</li>').join('');
  }

  els.stageBanner.hidden = !state.banner;
  els.stageBanner.textContent = state.banner;
  els.refitPanel.hidden = state.mode !== 'refit';
  if (state.mode === 'refit') {
    els.refitCredits.textContent = r.credits + ' credits';
    const upgradeKey = r.credits + '|' + UPGRADES.map((u) => (state.upgrades[u.id] ? '1' : '0')).join('');
    if (upgradeKey !== lastUpgradeKey) {
      lastUpgradeKey = upgradeKey;
      renderUpgrades();
    }
  }
  const ended = state.mode === 'won' || state.mode === 'lost';
  els.endPanel.hidden = !ended;
  if (ended) {
    els.endTitle.textContent = state.mode === 'won' ? 'Survey complete' : 'Survey lost';
    els.endText.textContent = state.mode === 'won'
      ? 'The Meridian docks with twenty science in the vault and the Threnos Key in hand. Eight worlds charted, a ruin opened, and the Quiet Reach is quiet no longer — it is mapped.'
      : 'The survey ends early. The Reach is still out there: fly gentler through the belt, refine ore before the tanks run dry, and dock to repair.';
    els.endStats.innerHTML =
      '<div><span>Worlds charted</span><strong>' + chartedCount(state) + ' / 8</strong></div>' +
      '<div><span>Science</span><strong>' + r.science + '</strong></div>' +
      '<div><span>Ore gathered</span><strong>' + state.stats.oreGathered + '</strong></div>' +
      '<div><span>Landings</span><strong>' + state.stats.landings + '</strong></div>' +
      '<div><span>Distance flown</span><strong>' + Math.round(state.stats.distanceFlown) + '</strong></div>' +
      '<div><span>Credits</span><strong>' + r.credits + '</strong></div>';
  }
}

/** Draw the current frame (map, surface, minimap). */
function draw(t) {
  if (state.mode === 'surface') {
    drawSurface(ctx, canvas, state, t);
  } else {
    drawMap(ctx, canvas, state, t);
    drawMinimap(ctx, canvas, state);
  }
}

/** Main loop: fixed-step-ish updates with a clamped dt, then draw + HUD. */
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!frozen) {
    const input = readInput();
    const before = state.mode;
    if (state.mode === 'map') updateShip(state, dt, input);
    if (state.mode === 'surface') updateRover(state, dt, input);
    advanceClock(state, dt);
    if (before !== 'won' && state.mode === 'won') sfx.win();
    if (before !== 'lost' && state.mode === 'lost') sfx.alarm();
  }
  draw(frozen ? 2.35 : now / 1000);
  refreshHud();
  if (!frozen) requestAnimationFrame(frame);
}

// Boot: screenshot scenes freeze one deterministic frame; normal play loops.
const shotName = new URLSearchParams(window.location.search).get('shot');
fitCanvas();
if (shotName) {
  const shot = buildShot(shotName);
  if (shot) {
    state = shot.state;
    frozen = true;
    if (shot.overlay === 'refit') state.mode = 'refit';
    draw(2.35);
    refreshHud();
    document.body.dataset.ready = 'shot-' + shotName;
  }
}
if (!frozen) {
  refreshHud();
  draw(0);
  document.body.dataset.ready = 'play';
  requestAnimationFrame(frame);
}
