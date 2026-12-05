// Starward — the Quiet Reach sector: star map data, planet catalogue,
// surface generation and the upgrade shelf. All layouts are seeded, so the
// sector is identical on every load.

import { rngFromWord, randInt, randFloat, pick, distance } from './rng.js';

/** Sector size in map units. The whole sector fits the star-map canvas. */
export const SECTOR = { width: 1000, height: 560 };

/** The asteroid belt: a horizontal band the ship must cross with care. */
export const BELT = { yTop: 238, yBottom: 292 };

/**
 * The nine charted bodies of the Quiet Reach. Port Meridian is home;
 * the other eight are the worlds worth reaching. Each carries a biome,
 * a survey yield, a surface hazard and one special site.
 */
export const PLANETS = [
  {
    id: 'port-meridian', name: 'Port Meridian', kind: 'station',
    x: 96, y: 472, radius: 15,
    colors: ['#ffd97a', '#e0a458', '#8a5a1e'],
    blurb: 'Home port. Dock to refuel, repair, sell ore and refit the Meridian.',
    oreYield: 0, scienceYield: 0, hazard: 'none', landable: false,
    site: 'Refit Bay & Market',
  },
  {
    id: 'saffron-deep', name: 'Saffron Deep', kind: 'desert',
    x: 238, y: 398, radius: 17,
    colors: ['#ffd9a0', '#e8a04c', '#9a5b1e'],
    blurb: 'Dune seas over buried riverbeds. Easy ore near the surface, dust devils on the flats.',
    oreYield: 3, scienceYield: 2, hazard: 'dust devil', landable: true,
    site: 'Buried Riverbed',
  },
  {
    id: 'verdania', name: 'Verdania', kind: 'jungle',
    x: 356, y: 150, radius: 19,
    colors: ['#a8e063', '#3f9e4d', '#14532d'],
    blurb: 'Canopy world humming with life. Rich science in the groves, spores thick on the wind.',
    oreYield: 1, scienceYield: 5, hazard: 'spore drift', landable: true,
    site: 'Singing Grove',
  },
  {
    id: 'cinderfall', name: 'Cinderfall', kind: 'volcanic',
    x: 478, y: 424, radius: 16,
    colors: ['#ffb199', '#e0521f', '#571f0d'],
    blurb: 'A forge world of black glass and lava rivers. Superb ore, if the rover can stand the heat.',
    oreYield: 5, scienceYield: 2, hazard: 'lava flow', landable: true,
    site: 'Glass Forge Vent',
  },
  {
    id: 'threnos', name: 'Threnos', kind: 'ruin',
    x: 588, y: 118, radius: 18,
    colors: ['#d8c9a3', '#a68d5b', '#4d3f24'],
    blurb: 'A silent ruin world. Something was built here, and something was left behind. Mission target.',
    oreYield: 2, scienceYield: 4, hazard: 'unstable ruins', landable: true,
    site: 'Ruin of Threnos — the Key',
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'ice',
    x: 672, y: 386, radius: 17,
    colors: ['#d9f6ff', '#7ec8e3', '#2b5f7a'],
    blurb: 'Cracked ice plains over a hidden ocean. Meltwater science and clean ore in the fissures.',
    oreYield: 3, scienceYield: 4, hazard: 'thin ice', landable: true,
    site: 'Fissure Observatory',
  },
  {
    id: 'pelagia', name: 'Pelagia', kind: 'ocean',
    x: 782, y: 172, radius: 20,
    colors: ['#9be7ff', '#2f7fd0', '#0d2f5e'],
    blurb: 'One wide ocean, a necklace of islands. Tide pools glitter with science samples.',
    oreYield: 1, scienceYield: 5, hazard: 'storm surge', landable: true,
    site: 'Tidepool Array',
  },
  {
    id: 'kharadun', name: 'Kharadun', kind: 'crystal',
    x: 862, y: 420, radius: 16,
    colors: ['#f3c6ff', '#9b59d0', '#3c1a5e'],
    blurb: 'Crystal forests that ring like bells. The richest ore in the Reach — and sharp ground.',
    oreYield: 6, scienceYield: 3, hazard: 'crystal shards', landable: true,
    site: 'Bell Crystal Forest',
  },
  {
    id: 'the-hollow', name: 'The Hollow', kind: 'gas giant',
    x: 928, y: 86, radius: 26,
    colors: ['#ffe3b3', '#d99a4e', '#6e4514'],
    blurb: 'A banded giant with a bright ring. No surface to land on — scan from orbit for deep science.',
    oreYield: 0, scienceYield: 8, hazard: 'radiation ring', landable: false,
    site: 'Ring Shepherd Moonlet',
  },
];

/** The four survey missions, in order. */
export const MISSIONS = [
  { id: 'chart-three', title: 'Chart 3 worlds', detail: 'Scan any 3 worlds from orbit', target: 3, reward: 40 },
  { id: 'gather-ore', title: 'Gather 12 ore', detail: 'Collect ore with the rover', target: 12, reward: 60 },
  { id: 'threnos-key', title: 'Recover Threnos Key', detail: 'Land on Threnos, reach the ruin', target: 1, reward: 100 },
  { id: 'bring-science', title: 'Bring science home', detail: 'Dock home carrying 20 science', target: 20, reward: 0 },
];

/** Upgrades sold at Port Meridian's refit bay. */
export const UPGRADES = [
  { id: 'drive', name: 'Efficient Drive', cost: 80, desc: 'Burns 35% less fuel on every burn.' },
  { id: 'hull', name: 'Reinforced Hull', cost: 70, desc: 'Raises maximum hull to 150 and patches 40 now.' },
  { id: 'scanner', name: 'Scanner Mk II', cost: 90, desc: 'Scans earn 50% more science and reveal special sites.' },
  { id: 'cargo', name: 'Cargo Bay', cost: 60, desc: 'Doubles ore capacity from 40 to 80.' },
];

/** Surface grid size for rover landings. */
export const SURFACE = { cols: 26, rows: 15 };

/** Biome tile palettes: [base, light, dark, hazard]. */
export const BIOME_TILES = {
  desert: ['#d9a45b', '#eec27f', '#b07f3a', '#8a5a1e'],
  jungle: ['#2e7d46', '#57b06a', '#1c5530', '#7a4d8f'],
  volcanic: ['#3a2a26', '#5a4038', '#241a17', '#ff6a2a'],
  ruin: ['#8a7a52', '#b3a071', '#5e5136', '#c94f2e'],
  ice: ['#bfe6f5', '#e8fbff', '#7fb8d4', '#2f7fd0'],
  ocean: ['#2f7fd0', '#5aa7e8', '#1a5596', '#ffd97a'],
  crystal: ['#5e3a8f', '#8a5fc0', '#3c1a5e', '#f3c6ff'],
  'gas giant': ['#d99a4e', '#ffe3b3', '#8a5a1e', '#e0521f'],
  station: ['#4a5a72', '#6b7f9e', '#2b3a52', '#ffc857'],
};

/**
 * Generate one planet's surface: tile variation, collectable nodes,
 * hazard tiles and the special site, all from the planet's own seed.
 */
export function generateSurface(planet) {
  const rng = rngFromWord('surface:' + planet.id);
  const tiles = [];
  for (let row = 0; row < SURFACE.rows; row++) {
    const line = [];
    for (let col = 0; col < SURFACE.cols; col++) line.push(rng());
    tiles.push(line);
  }
  const pad = { col: 2, row: SURFACE.rows - 3 };
  const taken = new Set([pad.col + ',' + pad.row]);
  const freeCell = (minPadDistance = 3) => {
    for (let tries = 0; tries < 120; tries++) {
      const col = randInt(rng, 1, SURFACE.cols - 2);
      const row = randInt(rng, 1, SURFACE.rows - 2);
      const key = col + ',' + row;
      if (!taken.has(key) && distance(col, row, pad.col, pad.row) > minPadDistance) {
        taken.add(key);
        return { col, row };
      }
    }
    return { col: SURFACE.cols - 3, row: 2 };
  };
  const nodes = [];
  const oreCount = Math.max(2, planet.oreYield + 2);
  const sciCount = Math.max(2, planet.scienceYield + 1);
  for (let i = 0; i < oreCount; i++) {
    nodes.push({ ...freeCell(), kind: 'ore', amount: randInt(rng, 2, 4), taken: false });
  }
  for (let i = 0; i < sciCount; i++) {
    nodes.push({ ...freeCell(), kind: 'science', amount: randInt(rng, 2, 4), taken: false });
  }
  const hazards = [];
  const hazardCount = planet.id === 'threnos' ? 7 : 5;
  for (let i = 0; i < hazardCount; i++) hazards.push(freeCell());
  const site = { ...freeCell(7), name: planet.site, visited: false };
  return { tiles, pad, nodes, hazards, site };
}

/** Precompute the starfield and nebula blobs for the map backdrop. */
export function generateBackdrop() {
  const rng = rngFromWord('quiet-reach-backdrop');
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({ x: rng() * SECTOR.width, y: rng() * SECTOR.height, r: randFloat(rng, 0.6, 1.9), tw: rng() * Math.PI * 2 });
  }
  const nebulae = [];
  const hues = ['#173a5e', '#2a1e4e', '#0e3a3a', '#3a1e3e'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: rng() * SECTOR.width, y: rng() * SECTOR.height,
      r: randFloat(rng, 90, 210), color: pick(rng, hues),
    });
  }
  const beltRocks = [];
  for (let i = 0; i < 90; i++) {
    beltRocks.push({
      x: rng() * SECTOR.width,
      y: BELT.yTop + rng() * (BELT.yBottom - BELT.yTop),
      r: randFloat(rng, 1.5, 4.5), spin: rng() * Math.PI * 2,
    });
  }
  return { stars, nebulae, beltRocks };
}

/** Look up a planet definition by id. */
export function planetById(id) {
  return PLANETS.find((p) => p.id === id) ?? null;
}
