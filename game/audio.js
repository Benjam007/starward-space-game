// Starward — tiny procedural sound effects. No audio files: every blip is
// synthesised with WebAudio, so the game needs no network and no assets.

let ctx = null;
let muted = false;

/** Lazily create the audio context on first user gesture. */
function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Play one short oscillator note. */
function tone(freq, seconds, type = 'sine', gain = 0.08, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const start = ac.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

/** Sound cues used across the game. */
export const sfx = {
  scan() { tone(660, 0.12, 'sine'); tone(990, 0.16, 'sine', 0.07, 0.09); },
  collect() { tone(880, 0.09, 'triangle'); tone(1320, 0.12, 'triangle', 0.06, 0.06); },
  land() { tone(220, 0.25, 'sawtooth', 0.05); tone(330, 0.2, 'sine', 0.07, 0.12); },
  dock() { tone(440, 0.14, 'triangle'); tone(554, 0.14, 'triangle', 0.07, 0.1); tone(659, 0.2, 'triangle', 0.07, 0.2); },
  buy() { tone(784, 0.1, 'square', 0.045); tone(1046, 0.14, 'square', 0.04, 0.08); },
  mission() { tone(523, 0.14, 'triangle'); tone(659, 0.14, 'triangle', 0.07, 0.11); tone(784, 0.22, 'triangle', 0.07, 0.22); },
  alarm() { tone(196, 0.18, 'sawtooth', 0.06); tone(196, 0.18, 'sawtooth', 0.06, 0.22); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, i * 0.14)); },
};

/** Toggle mute; returns the new muted flag. */
export function toggleMute() {
  muted = !muted;
  return muted;
}

/** Whether sound is currently muted. */
export function isMuted() {
  return muted;
}
