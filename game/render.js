// Starward — canvas rendering. Draws the star map, the rover surface and
// the minimap from game state. All decorative detail is seeded so frames
// are reproducible.

import { rngFromWord } from './rng.js';
import { PLANETS, SECTOR, BELT, SURFACE, BIOME_TILES, generateBackdrop, planetById } from './world.js';
import { ORBIT_RANGE, nearestPlanet } from './logic.js';

const BACKDROP = generateBackdrop();

/** Per-planet surface blotches, generated once per planet id. */
const blotchCache = new Map();
function planetBlotches(planet) {
  if (!blotchCache.has(planet.id)) {
    const rng = rngFromWord('blotches:' + planet.id);
    const spots = [];
    for (let i = 0; i < 7; i++) {
      spots.push({
        dx: (rng() - 0.5) * 1.3, dy: (rng() - 0.5) * 1.3,
        r: 0.18 + rng() * 0.3, light: rng() > 0.5,
      });
    }
    blotchCache.set(planet.id, spots);
  }
  return blotchCache.get(planet.id);
}

/** Map a sector point into canvas pixels for the given canvas size. */
function project(canvas, x, y) {
  return { x: (x / SECTOR.width) * canvas.width, y: (y / SECTOR.height) * canvas.height };
}

/** Draw the full star map: backdrop, belt, planets, course line, ship. */
export function drawMap(ctx, canvas, state, t) {
  const W = canvas.width;
  const H = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#060b18');
  grad.addColorStop(0.55, '#04070e');
  grad.addColorStop(1, '#0a1020');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Nebula clouds.
  for (const neb of BACKDROP.nebulae) {
    const p = project(canvas, neb.x, neb.y);
    const r = (neb.r / SECTOR.width) * W;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, neb.color + '55');
    g.addColorStop(1, neb.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Twinkling stars.
  for (const star of BACKDROP.stars) {
    const p = project(canvas, star.x, star.y);
    const tw = 0.55 + 0.45 * Math.sin(t * 1.6 + star.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawBelt(ctx, canvas);
  drawCourse(ctx, canvas, state, t);
  for (const planet of PLANETS) drawPlanet(ctx, canvas, state, planet, t);
  drawShip(ctx, canvas, state, t);
  drawMapLabels(ctx, canvas, state);
}

/** The asteroid belt band with its rocks and a warning label. */
function drawBelt(ctx, canvas) {
  const top = project(canvas, 0, BELT.yTop).y;
  const bottom = project(canvas, 0, BELT.yBottom).y;
  ctx.fillStyle = 'rgba(224, 164, 88, 0.07)';
  ctx.fillRect(0, top, canvas.width, bottom - top);
  ctx.strokeStyle = 'rgba(224, 164, 88, 0.35)';
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(0, top); ctx.lineTo(canvas.width, top);
  ctx.moveTo(0, bottom); ctx.lineTo(canvas.width, bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#b98d54';
  for (const rock of BACKDROP.beltRocks) {
    const p = project(canvas, rock.x, rock.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, rock.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '600 10px "Segoe UI", sans-serif';
  const beltLabel = 'ASTEROID BELT — CROSS WITH CARE';
  ctx.fillStyle = 'rgba(5, 10, 20, 0.68)';
  ctx.fillRect(12, top + 3, ctx.measureText(beltLabel).width + 10, 15);
  ctx.fillStyle = 'rgba(255, 201, 87, 0.9)';
  ctx.fillText(beltLabel, 17, top + 14);
}

/** Dashed course line from ship to destination, with a target reticle. */
function drawCourse(ctx, canvas, state, t) {
  if (!state.course) return;
  const from = project(canvas, state.ship.x, state.ship.y);
  const to = project(canvas, state.course.x, state.course.y);
  ctx.strokeStyle = 'rgba(87, 215, 255, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -t * 18;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(to.x, to.y, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to.x - 12, to.y); ctx.lineTo(to.x - 5, to.y);
  ctx.moveTo(to.x + 5, to.y); ctx.lineTo(to.x + 12, to.y);
  ctx.moveTo(to.x, to.y - 12); ctx.lineTo(to.x, to.y - 5);
  ctx.moveTo(to.x, to.y + 5); ctx.lineTo(to.x, to.y + 12);
  ctx.stroke();
}

/** One planet: orbit ring, shaded sphere, ring for the Hollow, status marks. */
function drawPlanet(ctx, canvas, state, planet, t) {
  const p = project(canvas, planet.x, planet.y);
  const r = (planet.radius / SECTOR.width) * canvas.width * 1.55;
  const record = state.planets[planet.id];
  const selected = state.selectedId === planet.id;
  const near = nearestPlanet(state).planet.id === planet.id;

  // Orbit ring.
  ctx.strokeStyle = selected ? 'rgba(87,215,255,0.85)' : 'rgba(120,160,210,0.35)';
  ctx.lineWidth = selected ? 1.8 : 1;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (near) {
    ctx.strokeStyle = 'rgba(126,231,135,0.5)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, (ORBIT_RANGE / SECTOR.width) * canvas.width, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Glow.
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 2.1);
  glow.addColorStop(0, planet.colors[1] + '44');
  glow.addColorStop(1, planet.colors[1] + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  if (planet.kind === 'station') {
    drawStation(ctx, p, r, t);
  } else {
    // Shaded sphere with seeded surface blotches.
    const g = ctx.createRadialGradient(p.x - r * 0.4, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
    g.addColorStop(0, planet.colors[0]);
    g.addColorStop(0.62, planet.colors[1]);
    g.addColorStop(1, planet.colors[2]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    for (const spot of planetBlotches(planet)) {
      ctx.fillStyle = spot.light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.arc(p.x + spot.dx * r, p.y + spot.dy * r, spot.r * r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.kind === 'gas giant') {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(p.x - r, p.y - r * 0.32, r * 2, r * 0.2);
      ctx.fillRect(p.x - r, p.y + r * 0.12, r * 2, r * 0.16);
    }
    ctx.restore();
    if (planet.kind === 'gas giant') {
      ctx.strokeStyle = 'rgba(255, 227, 179, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.55, r * 0.42, -0.18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Status badges: charted tick, mission marker on Threnos.
  ctx.font = '800 12px "Segoe UI", sans-serif';
  if (record.charted) {
    ctx.fillStyle = '#7ee787';
    ctx.fillText('✓', p.x + r * 0.72, p.y - r * 0.72);
  }
  if (planet.id === 'threnos' && !record.siteFound) {
    const pulse = 1 + 0.15 * Math.sin(t * 3);
    ctx.fillStyle = '#ffc857';
    ctx.font = '800 ' + Math.round(14 * pulse) + 'px "Segoe UI", sans-serif';
    ctx.fillText('!', p.x - r * 0.95, p.y - r * 0.72);
  }
  if (record.siteFound) {
    ctx.fillStyle = '#ffd97a';
    ctx.fillText('◆', p.x - r * 0.95, p.y - r * 0.72);
  }
}

/** Port Meridian drawn as a dock ring with spokes and a beacon. */
function drawStation(ctx, p, r, t) {
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * r * 0.95, p.y + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  const blink = Math.sin(t * 4) > 0 ? '#7ee787' : '#2e6b3e';
  ctx.fillStyle = blink;
  ctx.beginPath();
  ctx.arc(p.x, p.y - r * 0.95, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Planet names and yields under each world. */
function drawMapLabels(ctx, canvas, state) {
  ctx.textAlign = 'center';
  for (const planet of PLANETS) {
    const p = project(canvas, planet.x, planet.y);
    const r = (planet.radius / SECTOR.width) * canvas.width * 1.55;
    const record = state.planets[planet.id];
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillStyle = state.selectedId === planet.id ? '#aee9ff' : '#dce9f7';
    ctx.fillText(planet.name, p.x, p.y + r + 22);
    ctx.font = '600 10px "Segoe UI", sans-serif';
    ctx.fillStyle = '#8fb0d4';
    const sub = planet.kind === 'station'
      ? 'dock · refuel · refit'
      : record.charted
        ? 'charted ✓ · ore ' + planet.oreYield + ' · science ' + planet.scienceYield
        : 'uncharted · ' + planet.kind;
    ctx.fillText(sub, p.x, p.y + r + 35);
  }
  ctx.textAlign = 'left';
}

/** The survey ship: hull, cockpit, engine flame and a soft trail. */
function drawShip(ctx, canvas, state, t) {
  const p = project(canvas, state.ship.x, state.ship.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(state.ship.angle);
  if (state.ship.thrusting) {
    const flame = 13 + 4 * Math.sin(t * 22);
    const g = ctx.createLinearGradient(-9, 0, -9 - flame, 0);
    g.addColorStop(0, '#aee9ff');
    g.addColorStop(0.5, '#57d7ff');
    g.addColorStop(1, 'rgba(87,215,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-8, -3.4);
    ctx.lineTo(-9 - flame, 0);
    ctx.lineTo(-8, 3.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4.5, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#0e5f86';
  ctx.beginPath();
  ctx.arc(3.5, 0, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc857';
  ctx.fillRect(-7.5, -8.6, 4.5, 2.4);
  ctx.fillRect(-7.5, 6.2, 4.5, 2.4);
  ctx.restore();
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.fillStyle = '#aee9ff';
  ctx.fillText('MERIDIAN', p.x + 12, p.y - 10);
}

/** Draw a landed surface: biome tiles, hazards, nodes, site, ship and rover. */
export function drawSurface(ctx, canvas, state, t) {
  const planet = planetById(state.currentPlanetId);
  const surface = state.planets[planet.id].surface;
  const palette = BIOME_TILES[planet.kind] ?? BIOME_TILES.desert;
  const cw = canvas.width / SURFACE.cols;
  const ch = canvas.height / SURFACE.rows;

  for (let row = 0; row < SURFACE.rows; row++) {
    for (let col = 0; col < SURFACE.cols; col++) {
      const v = surface.tiles[row][col];
      ctx.fillStyle = v < 0.33 ? palette[0] : v < 0.72 ? palette[1] : palette[2];
      ctx.fillRect(col * cw, row * ch, cw + 1, ch + 1);
      // Deterministic ground detail: speckles, cracks and crystal glints.
      const speck = (v * 7919 + col * 131 + row * 17) % 1;
      ctx.fillStyle = speck > 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(col * cw + cw * (0.25 + speck * 0.5), row * ch + ch * 0.35, 1.8, 0, Math.PI * 2);
      ctx.arc(col * cw + cw * 0.7, row * ch + ch * (0.55 + speck * 0.3), 1.3, 0, Math.PI * 2);
      ctx.fill();
      if (planet.kind === 'crystal' && v > 0.78) {
        ctx.fillStyle = 'rgba(243,198,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(col * cw + cw / 2, row * ch + 3);
        ctx.lineTo(col * cw + cw / 2 + 3.5, row * ch + ch - 3);
        ctx.lineTo(col * cw + cw / 2 - 3.5, row * ch + ch - 3);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Ocean worlds: water with island tiles around the pad and nodes.
  if (planet.kind === 'ocean') {
    ctx.fillStyle = 'rgba(20, 70, 140, 0.25)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Hazard tiles with an animated warning pulse and a warning glyph.
  for (const h of surface.hazards) {
    const pulse = 0.55 + 0.3 * Math.sin(t * 3 + h.col);
    ctx.fillStyle = palette[3];
    ctx.globalAlpha = pulse;
    ctx.fillRect(h.col * cw + 2, h.row * ch + 2, cw - 4, ch - 4);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(h.col * cw + 2, h.row * ch + 2, cw - 4, ch - 4);
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('!', h.col * cw + cw / 2, h.row * ch + ch / 2 + 4);
    ctx.textAlign = 'left';
  }

  // Landing pad and the parked ship.
  const padX = surface.pad.col * cw;
  const padY = surface.pad.row * ch;
  ctx.fillStyle = '#22385e';
  ctx.fillRect(padX - 3, padY - 3, cw + 6, ch + 6);
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX - 3, padY - 3, cw + 6, ch + 6);
  ctx.save();
  ctx.translate(padX + cw / 2, padY + ch / 2);
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-4, 0); ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.fillStyle = '#aee9ff';
  ctx.fillText('LANDING PAD — E TO LIFT OFF', padX - 6, padY - 9);

  // Special site: ruin towers on Threnos, a beacon shrine elsewhere.
  drawSite(ctx, planet, surface.site, cw, ch, t);

  // Resource nodes: amber ore crystals, green science samples.
  for (const node of surface.nodes) {
    const cx = node.col * cw + cw / 2;
    const cy = node.row * ch + ch / 2;
    if (node.taken) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const glow = 0.6 + 0.4 * Math.sin(t * 2.4 + node.col * 1.3);
    ctx.globalAlpha = glow;
    ctx.fillStyle = node.kind === 'ore' ? '#ffc857' : '#7ee787';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = node.kind === 'ore' ? '#e0a458' : '#2e9e4d';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 6.5, cy + 6);
    ctx.lineTo(cx - 6.5, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.font = '800 9.5px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(node.kind === 'ore' ? 'ORE' : 'SCI', cx, cy + 19);
    ctx.textAlign = 'left';
  }

  drawRover(ctx, state, cw, ch, t);
  drawSurfaceHud(ctx, canvas, state, planet);
}

/** The special site structure, brighter once surveyed. */
function drawSite(ctx, planet, site, cw, ch, t) {
  const cx = site.col * cw + cw / 2;
  const cy = site.row * ch + ch / 2;
  ctx.save();
  ctx.translate(cx, cy);
  if (planet.id === 'threnos') {
    ctx.fillStyle = site.visited ? '#ffd97a' : '#2b2417';
    ctx.fillRect(-11, -4, 5, 13);
    ctx.fillRect(6, -4, 5, 13);
    ctx.fillRect(-13, -11, 26, 5);
    ctx.fillStyle = site.visited ? '#fff3c4' : '#57d7ff';
    ctx.beginPath();
    ctx.arc(0, 2, 3.4 + Math.sin(t * 2.6) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = site.visited ? '#7ee787' : '#eaf6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = site.visited ? '#7ee787' : '#57d7ff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const label = site.visited ? site.name + ' ✓' : site.name;
  ctx.font = '800 10.5px "Segoe UI", sans-serif';
  const labelWidth = ctx.measureText(label).width + 12;
  const labelY = Math.max(4, cy - 30);
  ctx.fillStyle = 'rgba(5, 10, 20, 0.78)';
  ctx.beginPath();
  ctx.roundRect(cx - labelWidth / 2, labelY, labelWidth, 16, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, labelY + 11.5);
  ctx.textAlign = 'left';
}

/** The rover: body, wheels, mast and a headlight cone. */
function drawRover(ctx, state, cw, ch, t) {
  const x = state.rover.x * cw;
  const y = state.rover.y * ch;
  const cone = ctx.createRadialGradient(x, y, 4, x, y, 66);
  cone.addColorStop(0, 'rgba(255, 244, 200, 0.30)');
  cone.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.arc(x, y, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.strokeStyle = '#0e5f86';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 14, y - 7.5, 28, 15, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0e5f86';
  ctx.fillRect(x - 9, y - 4, 10, 5);
  ctx.fillStyle = '#22385e';
  for (const dx of [-10, 0, 10]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + 9, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#57d7ff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 7.5);
  ctx.lineTo(x + 4, y - 16);
  ctx.stroke();
  ctx.fillStyle = Math.sin(t * 5) > 0 ? '#ffc857' : '#8a5a1e';
  ctx.beginPath();
  ctx.arc(x + 4, y - 18, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 10.5px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ROVER', x + 17, y - 9);
}

/** Small surface readout: planet name, rover energy, nodes remaining. */
function drawSurfaceHud(ctx, canvas, state, planet) {
  const surface = state.planets[planet.id].surface;
  const left = surface.nodes.filter((n) => !n.taken).length;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.82)';
  ctx.fillRect(10, 10, 296, 52);
  ctx.strokeStyle = '#33507e';
  ctx.strokeRect(10, 10, 296, 52);
  ctx.font = '800 13px "Segoe UI", sans-serif';
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(planet.name + ' — surface survey', 20, 31);
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.fillStyle = '#9db8d6';
  ctx.fillText('Energy ' + Math.round(state.rover.energy) + '%  ·  nodes left ' + left +
    '  ·  ' + planet.hazard, 20, 50);
  // Energy bar.
  ctx.fillStyle = '#14223a';
  ctx.fillRect(214, 22, 80, 7);
  ctx.fillStyle = state.rover.energy > 35 ? '#7ee787' : '#ff8f7a';
  ctx.fillRect(214, 22, 80 * (state.rover.energy / 100), 7);
}

/** Minimap inset for the star map: sector outline, planets, ship dot. */
export function drawMinimap(ctx, canvas, state) {
  const w = 168;
  const h = 96;
  const x0 = 12;
  const y0 = 12;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.85)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#33507e';
  ctx.strokeRect(x0, y0, w, h);
  ctx.font = '700 9px "Segoe UI", sans-serif';
  ctx.fillStyle = '#8fb0d4';
  ctx.fillText('SECTOR MAP', x0 + 7, y0 + 13);
  for (const planet of PLANETS) {
    const px = x0 + (planet.x / SECTOR.width) * w;
    const py = y0 + 8 + (planet.y / SECTOR.height) * (h - 14);
    ctx.fillStyle = planet.colors[1];
    ctx.beginPath();
    ctx.arc(px, py, planet.kind === 'station' ? 3.4 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (state.planets[planet.id].charted) {
      ctx.fillStyle = '#7ee787';
      ctx.fillRect(px - 1, py - 6.5, 2, 2);
    }
  }
  const sx = x0 + (state.ship.x / SECTOR.width) * w;
  const sy = y0 + 8 + (state.ship.y / SECTOR.height) * (h - 14);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#57d7ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
