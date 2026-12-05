// Starward — deterministic randomness.
// Every random choice in the game flows from a seeded generator so a fresh
// survey always starts identically and screenshot scenes are reproducible.

/** Classic mulberry32 generator: tiny, fast, good enough for starfields. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn a short string into a stable 32-bit seed. */
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A generator seeded from a word, e.g. one stream per planet. */
export function rngFromWord(word) {
  return mulberry32(hashString(word));
}

/** Integer in [min, max] inclusive, drawn from rng. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max), drawn from rng. */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of list using rng. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Clamp value into [min, max]. */
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Euclidean distance between two points. */
export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
