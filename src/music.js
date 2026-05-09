// music.js — Adaptive layered music manager

import {
  getZone, getProgression, getChordTones, getScaleTones,
  midiToFreq, snapToChord, pickComplementNote, setCurrentChord,
} from './harmony.js';
import { playNote } from './instruments.js';

const BPM = 84;
const BEAT_DUR = 60 / BPM;
const BEATS_PER_BAR = 4;
const BARS_IN_PROG = 4;
const TOTAL_BEATS = BEATS_PER_BAR * BARS_IN_PROG;

const ZONE_INST = { meadow: 'kalimba', water: 'toyPiano', mystery: 'glockenspiel' };

const ANIMAL_SPECS = {
  sheep: { instrument: 'mutedTrumpet', beats: [1, 3] },
  bunny: { instrument: 'marimba',      beats: [0, 1, 2, 3] },
  duck:  { instrument: 'clarinet',     beats: [2] },
  cow:   { instrument: 'uprightBass',  beats: [0] },
  frog:  { instrument: 'accordion',    beats: [1, 2] },
};

const RHYTHM = ['kick', null, 'hat', null, 'snare', null, 'hat', null];

const LULLABY = [72, 71, 67, 64, 60, 64, 67, 71, 72, 74, 72, 71, 67, 64, 60, 60];

export function createMusicManager(ctx, compressor) {
  // ── Routing ─────────────────────────────────────
  const musicBus = ctx.createGain();
  musicBus.gain.value = 0.55;
  musicBus.connect(compressor);

  const layers = {};
  for (const name of ['pad', 'rhythm', 'melody', 'animal', 'sparkle', 'night']) {
    layers[name] = ctx.createGain();
    layers[name].gain.value = name === 'pad' ? 1 : 0;
    layers[name].connect(musicBus);
  }

  // ── Clock ───────────────────────────────────────
  let nextBeatTime = ctx.currentTime + 0.5;
  let beatIndex = 0;

  // ── Zone ────────────────────────────────────────
  let currentZone = 'meadow';
  let pendingZone = 'meadow';
  let zoneStable = 0;
  let progression = getProgression('meadow');

  // ── Chord ───────────────────────────────────────
  let chordName = progression[0];
  let chordTones = getChordTones(chordName);
  setCurrentChord(chordTones);

  // ── Pad ─────────────────────────────────────────
  const padOscs = [];
  let padLfo = null;

  function _initPad() {
    padLfo = ctx.createOscillator();
    padLfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.06;
    padLfo.connect(lfoG);

    const voicing = _padVoice(chordTones);
    voicing.forEach((midi, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = (i % 2 === 0 ? 1 : -1) * 4;
      g.gain.value = 0.08 - i * 0.01;
      lfoG.connect(g.gain);
      osc.connect(g);
      g.connect(layers.pad);
      osc.start();
      padOscs.push(osc);
    });
    padLfo.start();
  }

  function _padVoice(tones) {
    return tones.map(m => { let v = m; while (v > 60) v -= 12; while (v < 48) v += 12; return v; });
  }

  function _glidePad(tones, time) {
    const v = _padVoice(tones);
    padOscs.forEach((osc, i) => {
      if (i < v.length) osc.frequency.linearRampToValueAtTime(midiToFreq(v[i]), time + 0.2);
    });
  }

  // ── Rhythm ──────────────────────────────────────
  let _noiseBufCache = null;

  function _noiseBuf(dur) {
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  function _kick(time) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, time);
    osc.frequency.exponentialRampToValueAtTime(50, time + 0.06);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(0.12, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
    osc.connect(env); env.connect(layers.rhythm);
    osc.start(time); osc.stop(time + 0.2);
  }

  function _snare(time) {
    const src = ctx.createBufferSource();
    src.buffer = _noiseBuf(0.12);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.08, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    src.connect(f); f.connect(env); env.connect(layers.rhythm);
    src.start(time); src.stop(time + 0.15);
  }

  function _hat(time) {
    const src = ctx.createBufferSource();
    src.buffer = _noiseBuf(0.04);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 6000;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.05, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(f); f.connect(env); env.connect(layers.rhythm);
    src.start(time); src.stop(time + 0.06);
  }

  function _scheduleRhythm(time, beat) {
    const hit = RHYTHM[beat % RHYTHM.length];
    if (hit === 'kick') _kick(time);
    else if (hit === 'snare') _snare(time);
    else if (hit === 'hat') _hat(time);
  }

  // ── Melody ──────────────────────────────────────
  let lastMelodyMidi = 67;

  function _scheduleMelody(time) {
    const scale = getScaleTones(chordName);
    const idx = _nearest(scale, lastMelodyMidi);
    const step = Math.random() < 0.15
      ? Math.floor(Math.random() * 5) - 2
      : (Math.random() < 0.5 ? 1 : -1);
    lastMelodyMidi = scale[Math.max(0, Math.min(scale.length - 1, idx + step))];
    const inst = ZONE_INST[currentZone] || 'kalimba';
    playNote(inst, ctx, midiToFreq(lastMelodyMidi), time, BEAT_DUR * 1.5, 0.1, layers.melody);
  }

  function _nearest(arr, target) {
    let best = 0, bd = Math.abs(arr[0] - target);
    for (let i = 1; i < arr.length; i++) {
      const d = Math.abs(arr[i] - target);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // ── Animal layer ────────────────────────────────
  let nearbyAnimals = [];

  function _scheduleAnimals(time, beatInBar) {
    for (const a of nearbyAnimals) {
      const spec = ANIMAL_SPECS[a.type];
      if (!spec || !spec.beats.includes(beatInBar)) continue;
      let midi = chordTones[Math.floor(Math.random() * chordTones.length)];
      if (a.type === 'cow') midi -= 12;
      if (a.type === 'bunny') midi += 12;
      const dur = a.type === 'bunny' ? BEAT_DUR * 0.3 : BEAT_DUR * 0.8;
      playNote(spec.instrument, ctx, midiToFreq(midi), time, dur, 0.07, layers.animal);
    }
  }

  // ── Sparkle ─────────────────────────────────────
  function _triggerSparkle(time) {
    const n = 8 + Math.floor(Math.random() * 5);
    const high = chordTones.map(t => t + 24);
    for (let i = 0; i < n; i++) {
      const t = time + i * (0.08 + Math.random() * 0.07);
      let midi = high[Math.floor(Math.random() * high.length)];
      if (Math.random() < 0.3) midi += 12;
      const cents = Math.random() * 20 - 10;
      const freq = midiToFreq(midi) * Math.pow(2, cents / 1200);
      playNote('glockenspiel', ctx, freq, t, 2.0, 0.05 * (1 - i / n), layers.sparkle);
    }
    layers.sparkle.gain.cancelScheduledValues(time);
    layers.sparkle.gain.setValueAtTime(1, time);
    layers.sparkle.gain.setValueAtTime(1, time + 1.5);
    layers.sparkle.gain.linearRampToValueAtTime(0, time + 3);
  }

  // ── Night layer ─────────────────────────────────
  let nightIdx = 0;
  const crickets = [0, 0, 0];
  let owlTimer = 15;
  let isBedtime = false;

  function _scheduleNightNote(time) {
    const midi = LULLABY[nightIdx % LULLABY.length] + 12;
    playNote('musicBox', ctx, midiToFreq(midi), time, BEAT_DUR * 3, 0.07, layers.night);
    nightIdx++;
  }

  function _updateNight(dt) {
    if (!isBedtime) return;
    const now = ctx.currentTime;

    for (let i = 0; i < crickets.length; i++) {
      crickets[i] -= dt;
      if (crickets[i] > 0) continue;
      crickets[i] = 1 + Math.random() * 2;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 3800 + Math.random() * 400;
      env.gain.setValueAtTime(0.015, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.004);
      osc.connect(env); env.connect(layers.night);
      osc.start(now); osc.stop(now + 0.006);
    }

    owlTimer -= dt;
    if (owlTimer > 0) return;
    owlTimer = 15 + Math.random() * 10;
    [{ f: 392, d: 0 }, { f: 329.63, d: 0.18 }].forEach(({ f, d }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      env.gain.setValueAtTime(0, now + d);
      env.gain.linearRampToValueAtTime(0.035, now + d + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, now + d + 0.15);
      osc.connect(env); env.connect(layers.night);
      osc.start(now + d); osc.stop(now + d + 0.2);
    });
  }

  // ── Layer gains ─────────────────────────────────
  const targets = { pad: 1, rhythm: 0, melody: 0, animal: 0, night: 0 };

  function _updateGains(speed) {
    const now = ctx.currentTime;
    const next = {
      pad:    isBedtime ? 0.5 : 1,
      rhythm: isBedtime ? 0 : Math.min(1, Math.max(0, (speed - 0.5) / 4.5)),
      melody: isBedtime ? 0.2 : Math.min(1, speed / 2),
      animal: nearbyAnimals.length > 0 ? Math.min(1, nearbyAnimals.length * 0.35) : 0,
      night:  isBedtime ? 1 : 0,
    };
    for (const key of Object.keys(next)) {
      if (Math.abs(next[key] - targets[key]) > 0.02) {
        targets[key] = next[key];
        layers[key].gain.setTargetAtTime(next[key], now, 1.5);
      }
    }
  }

  // ── Zone ────────────────────────────────────────
  function _updateZone(dt, trackT) {
    const z = getZone(trackT);
    if (z !== pendingZone) { pendingZone = z; zoneStable = 0; }
    zoneStable += dt;
    if (pendingZone !== currentZone && zoneStable > 0.5) {
      currentZone = pendingZone;
      progression = getProgression(currentZone);
    }
  }

  // ── Beat scheduler ──────────────────────────────
  function _scheduleBeat(time, beat) {
    const bar = Math.floor(beat / BEATS_PER_BAR) % BARS_IN_PROG;
    const bib = beat % BEATS_PER_BAR;

    if (bib === 0) {
      chordName = progression[bar];
      chordTones = getChordTones(chordName);
      setCurrentChord(chordTones);
      _glidePad(chordTones, time);
    }

    _scheduleRhythm(time, beat);
    if (bib === 0 || bib === 2) _scheduleMelody(time);
    _scheduleAnimals(time, bib);
    if (isBedtime && bib === 0) _scheduleNightNote(time);
  }

  // ── Init ────────────────────────────────────────
  _initPad();

  // ── Public API ──────────────────────────────────
  return {
    update(dt, gameState) {
      nearbyAnimals = gameState.nearbyAnimals || [];
      _updateZone(dt, gameState.trainT || 0);
      _updateGains(gameState.speed || 0);
      _updateNight(dt);

      const lookAhead = 0.1;
      while (nextBeatTime < ctx.currentTime + lookAhead) {
        _scheduleBeat(nextBeatTime, beatIndex);
        beatIndex = (beatIndex + 1) % TOTAL_BEATS;
        nextBeatTime += BEAT_DUR;
      }
    },

    getCurrentChord() {
      return { name: chordName, tones: [...chordTones] };
    },

    getHarmonizedWhistleFreqs() {
      return [392.00, 587.33, 784.00].map(f => snapToChord(f, chordTones));
    },

    onWhistle(animalList) {
      const now = ctx.currentTime;
      _triggerSparkle(now);
      if (!animalList || animalList.length === 0) return;
      animalList.forEach((a, i) => {
        const delay = 0.2 + i * (0.1 + Math.random() * 0.1);
        const midi = pickComplementNote(chordTones.slice(0, 2), chordTones);
        const spec = ANIMAL_SPECS[a.type];
        if (spec) playNote(spec.instrument, ctx, midiToFreq(midi + 12), now + delay, 0.8, 0.08, layers.animal);
      });
    },

    setBedtime(on) {
      isBedtime = on;
      if (on) {
        nightIdx = 0;
        crickets[0] = Math.random() * 2;
        crickets[1] = 1 + Math.random() * 2;
        crickets[2] = 2 + Math.random() * 2;
        owlTimer = 5 + Math.random() * 10;
        if (padLfo) padLfo.frequency.linearRampToValueAtTime(0.03, ctx.currentTime + 2);
      } else {
        if (padLfo) padLfo.frequency.linearRampToValueAtTime(0.07, ctx.currentTime + 2);
      }
    },
  };
}
