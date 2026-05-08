// audio.js — Procedural Web Audio API engine
// All music is synthesised — no external files needed.

let ctx = null;
let master = null;
let compressor = null;
let weatherFilter = null;
let melodyInterval = null;
let isRaining = false;

// Pentatonic C-major scale (frequencies in Hz)
const PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
// Chord intervals over C root (ratios)
const CHORD_RATIOS = [1, 1.25, 1.5, 2]; // root, major-3rd, 5th, octave

let chordOscillators = [];
let lfoNode = null;

// ── Bootstrap ──────────────────────────────────────────────────────────────────
export function initAudio() {
  // Must be called from a user gesture
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    _buildGraph();
  } catch (e) {
    console.warn('Web Audio not available:', e);
  }
}

function _buildGraph() {
  // Compressor → master gain → destination
  compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.ratio.value     = 4;

  master = ctx.createGain();
  master.gain.value = 0.5;

  weatherFilter = ctx.createBiquadFilter();
  weatherFilter.type = 'lowpass';
  weatherFilter.frequency.value = 22000;

  compressor.connect(weatherFilter);
  weatherFilter.connect(master);
  master.connect(ctx.destination);

  _startAmbientMusic();
  _startMelody();
}

function _startAmbientMusic() {
  // LFO for gentle breathing
  lfoNode = ctx.createOscillator();
  lfoNode.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.06;
  lfoNode.connect(lfoGain);

  const ROOT = 130.81; // C3

  CHORD_RATIOS.forEach((ratio, i) => {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = ROOT * ratio;
    osc.detune.value = (i % 2 === 0 ? 1 : -1) * 4; // slight warmth
    gain.gain.value = 0.08 - i * 0.01;

    lfoGain.connect(gain.gain); // LFO modulates chord gain
    osc.connect(gain);
    gain.connect(compressor);
    osc.start();
    chordOscillators.push(osc);
  });

  lfoNode.start();
}

function _startMelody() {
  // Pentatonic note drips every 1.8–3.5s
  const scheduleNote = () => {
    if (!ctx) return;
    const freq = PENTA[Math.floor(Math.random() * PENTA.length)];
    _playMelodyNote(freq, 0.12, Math.random() * 0.12 + 0.12);
    const delay = 1800 + Math.random() * 1700;
    melodyInterval = setTimeout(scheduleNote, delay);
  };
  scheduleNote();
}

function _playMelodyNote(freq, gain, dur) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  env.gain.setValueAtTime(0, ctx.currentTime);
  env.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.025);
  env.gain.linearRampToValueAtTime(gain * 0.7, ctx.currentTime + dur * 0.4);
  env.gain.linearRampToValueAtTime(0, ctx.currentTime + dur);
  osc.connect(env);
  env.connect(compressor);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.05);
}

// ── Public API ─────────────────────────────────────────────────────────────────

export function playWhistle() {
  if (!ctx) return;
  const now = ctx.currentTime;

  // Two-tone steam whistle: primary + a perfect 5th above
  // Triangle oscillators for richer harmonics than sine
  const tones = [
    { freq: 440, gain: 0.16, delay: 0 },       // A4 primary
    { freq: 659.25, gain: 0.11, delay: 0.02 },  // E5 (perfect 5th)
  ];

  tones.forEach(({ freq, gain, delay }) => {
    const t = now + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq - 15, t);           // start slightly flat
    osc.frequency.linearRampToValueAtTime(freq, t + 0.06); // slide up into pitch
    osc.frequency.setValueAtTime(freq, t + 0.55);
    osc.frequency.linearRampToValueAtTime(freq - 8, t + 0.85); // droop at end

    // Vibrato via LFO modulating detune (~5 Hz, ±8 cents)
    const vibLfo = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibLfo.frequency.value = 5;
    vibGain.gain.value = 8;
    vibLfo.connect(vibGain);
    vibGain.connect(osc.detune);
    vibLfo.start(t);
    vibLfo.stop(t + 0.95);

    // ADSR envelope
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.04);      // attack
    env.gain.setValueAtTime(gain * 0.9, t + 0.35);          // sustain
    env.gain.linearRampToValueAtTime(gain * 0.7, t + 0.6);  // decay
    env.gain.linearRampToValueAtTime(0, t + 0.9);           // release

    osc.connect(env);
    env.connect(compressor);
    osc.start(t);
    osc.stop(t + 0.95);
  });
}

export function playHorn() {
  if (!ctx) return;
  const now = ctx.currentTime;
  // Celebratory 3-note ascending fanfare
  const notes = [329.63, 440, 523.25]; // E4, A4, C5
  notes.forEach((freq, i) => {
    const t = now + i * 0.1;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.18, t + 0.02);
    env.gain.setValueAtTime(0.15, t + 0.12);
    env.gain.linearRampToValueAtTime(0, t + 0.3);
    osc.connect(env);
    env.connect(compressor);
    osc.start(t);
    osc.stop(t + 0.35);
  });
}

export function playWaveSound() {
  if (!ctx) return;
  const now = ctx.currentTime;
  // Happy ascending sparkle ping
  const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  notes.forEach((freq, i) => {
    const t = now + i * 0.06;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.12 - i * 0.02, t + 0.015);
    env.gain.linearRampToValueAtTime(0, t + 0.18);
    osc.connect(env);
    env.connect(compressor);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}

export function playReactionSound(type) {
  if (!ctx) return;
  if (type === 'animal') {
    // Cheerful upward sweep
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(660, ctx.currentTime + 0.2);
    env.gain.setValueAtTime(0.12, ctx.currentTime);
    env.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
    osc.connect(env); env.connect(compressor);
    osc.start(); osc.stop(ctx.currentTime + 0.3);
  } else if (type === 'object') {
    // Two-note chime
    [392, 523].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t = ctx.currentTime + i * 0.1;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.13, t + 0.02);
      env.gain.linearRampToValueAtTime(0, t + 0.22);
      osc.connect(env); env.connect(compressor);
      osc.start(t); osc.stop(t + 0.25);
    });
  } else if (type === 'delight') {
    // Three-note ascending arpeggio
    [523, 659, 784].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = ctx.currentTime + i * 0.13;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.15, t + 0.02);
      env.gain.linearRampToValueAtTime(0, t + 0.2);
      osc.connect(env); env.connect(compressor);
      osc.start(t); osc.stop(t + 0.25);
    });
  }
}

export function setWeather(raining) {
  if (!ctx) return;
  isRaining = raining;
  const now = ctx.currentTime;
  if (raining) {
    weatherFilter.frequency.linearRampToValueAtTime(900, now + 2.5);
    master.gain.linearRampToValueAtTime(0.38, now + 2);
  } else {
    weatherFilter.frequency.linearRampToValueAtTime(22000, now + 2.5);
    master.gain.linearRampToValueAtTime(0.5, now + 2);
  }
}

export function update(_dt) {
  // Future: speed-reactive music layers
}
