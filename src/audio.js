// audio.js — Procedural Web Audio API SFX engine
// Music is handled by music.js; this module owns SFX and shared audio nodes.

let ctx = null;
let master = null;
let compressor = null;
let weatherFilter = null;
let isRaining = false;
let railBedNoise = null;
let railBedGain = null;
let chuffTimer = 0;
let chuffInterval = 0.42;
let lastSpeed = 0;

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

  _startRailBed();
}

export function getAudioContext() { return ctx; }
export function getCompressor() { return compressor; }

function _startRailBed() {
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.35;
  }

  railBedNoise = ctx.createBufferSource();
  railBedNoise.buffer = buffer;
  railBedNoise.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 520;
  filter.Q.value = 0.75;

  railBedGain = ctx.createGain();
  railBedGain.gain.value = 0;

  railBedNoise.connect(filter);
  filter.connect(railBedGain);
  railBedGain.connect(compressor);
  railBedNoise.start();
}

function _noiseBurst(start, duration, gain, lowpass = 1200) {
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const fade = 1 - i / bufferSize;
    data[i] = (Math.random() * 2 - 1) * fade;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.01);
  env.gain.exponentialRampToValueAtTime(0.001, start + duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(compressor);
  src.start(start);
  src.stop(start + duration + 0.02);
}

// ── Public API ─────────────────────────────────────────────────────────────────

export function playWhistle(freqs) {
  if (!ctx) return;
  const now = ctx.currentTime;

  _noiseBurst(now, 0.18, 0.05, 2400);

  const tones = [
    { freq: freqs?.[0] ?? 392.00, gain: 0.12, delay: 0 },
    { freq: freqs?.[1] ?? 587.33, gain: 0.09, delay: 0.015 },
    { freq: freqs?.[2] ?? 784.00, gain: 0.045, delay: 0.03 },
  ];

  tones.forEach(({ freq, gain, delay }) => {
    const t = now + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq - 18, t);
    osc.frequency.linearRampToValueAtTime(freq, t + 0.08);
    osc.frequency.setValueAtTime(freq, t + 0.62);
    osc.frequency.linearRampToValueAtTime(freq - 16, t + 1.05);

    const vibLfo = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibLfo.frequency.value = 4.8;
    vibGain.gain.value = 10;
    vibLfo.connect(vibGain);
    vibGain.connect(osc.detune);
    vibLfo.start(t);
    vibLfo.stop(t + 0.95);

    // ADSR envelope
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.06);
    env.gain.setValueAtTime(gain * 0.86, t + 0.5);
    env.gain.linearRampToValueAtTime(gain * 0.55, t + 0.82);
    env.gain.linearRampToValueAtTime(0, t + 1.08);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 1800;
    osc.connect(toneFilter);
    toneFilter.connect(env);
    env.connect(compressor);
    osc.start(t);
    osc.stop(t + 1.12);
  });
}

export function playHorn() {
  if (!ctx) return;
  const now = ctx.currentTime;

  // Shorter, brassier horn with mild detune instead of a toy fanfare.
  [220, 277.18, 329.63].forEach((freq, i) => {
    const t = now + i * 0.012;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = i === 1 ? -5 : 4;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.linearRampToValueAtTime(850, t + 0.35);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.08, t + 0.025);
    env.gain.setValueAtTime(0.075, t + 0.16);
    env.gain.linearRampToValueAtTime(0, t + 0.42);
    osc.connect(filter);
    filter.connect(env);
    env.connect(compressor);
    osc.start(t);
    osc.stop(t + 0.46);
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

export function update(dt, speed = 0) {
  if (!ctx) return;

  lastSpeed += (Math.abs(speed) - lastSpeed) * Math.min(1, dt * 5);
  const speedNorm = Math.min(1, lastSpeed / 10);

  if (railBedGain) {
    railBedGain.gain.setTargetAtTime(speedNorm * 0.035, ctx.currentTime, 0.08);
  }

  if (lastSpeed < 0.6) {
    chuffTimer = 0;
    return;
  }

  chuffInterval = Math.max(0.14, 0.52 - speedNorm * 0.36);
  chuffTimer += dt;
  while (chuffTimer >= chuffInterval) {
    chuffTimer -= chuffInterval;
    _playChuff(speedNorm);
  }
}

function _playChuff(speedNorm) {
  const now = ctx.currentTime;
  const gain = 0.035 + speedNorm * 0.06;
  _noiseBurst(now, 0.09, gain, 900 + speedNorm * 1100);

  const thump = ctx.createOscillator();
  const env = ctx.createGain();
  thump.type = 'triangle';
  thump.frequency.setValueAtTime(95 + speedNorm * 40, now);
  thump.frequency.exponentialRampToValueAtTime(55, now + 0.08);
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(0.035 + speedNorm * 0.025, now + 0.008);
  env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  thump.connect(env);
  env.connect(compressor);
  thump.start(now);
  thump.stop(now + 0.13);
}
