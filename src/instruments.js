// instruments.js — Synthesized instrument voice patches
// Each instrument: (ctx, freq, time, dur, gain, out) => void
// Can be swapped for sample-based playback later via the same playNote() API.

function _additive(ctx, freq, time, dur, gain, out, partials, attack) {
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = p.type || 'sine';
    osc.frequency.value = freq * p.ratio;
    if (p.detune) osc.detune.value = p.detune;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain * p.amp, time + attack);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(env);
    env.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }
}

const instruments = {
  glockenspiel(ctx, freq, time, dur, gain, out) {
    _additive(ctx, freq, time, dur, gain, out, [
      { ratio: 1, amp: 0.6 },
      { ratio: 3, amp: 0.25 },
      { ratio: 5.4, amp: 0.08 },
    ], 0.002);
  },

  kalimba(ctx, freq, time, dur, gain, out) {
    _additive(ctx, freq, time, dur, gain, out, [
      { ratio: 1, amp: 0.7 },
      { ratio: 2, amp: 0.2 },
      { ratio: 3, amp: 0.05 },
    ], 0.001);
  },

  toyPiano(ctx, freq, time, dur, gain, out) {
    _additive(ctx, freq, time, dur, gain, out, [
      { ratio: 1, amp: 0.5 },
      { ratio: 1.003, amp: 0.5 },
      { ratio: 2, amp: 0.15 },
    ], 0.005);
  },

  marimba(ctx, freq, time, dur, gain, out) {
    _additive(ctx, freq, time, dur, gain, out, [
      { ratio: 1, amp: 0.65 },
      { ratio: 4, amp: 0.2 },
      { ratio: 10, amp: 0.03 },
    ], 0.001);
  },

  musicBox(ctx, freq, time, dur, gain, out) {
    _additive(ctx, freq, time, dur, gain, out, [
      { ratio: 1, amp: 0.8 },
      { ratio: 3, amp: 0.15 },
    ], 0.001);
  },

  mutedTrumpet(ctx, freq, time, dur, gain, out) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 800;
    filter.Q.value = 2;
    const atk = 0.04, rel = 0.2;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + atk);
    env.gain.linearRampToValueAtTime(gain * 0.7, time + atk + 0.05);
    env.gain.setValueAtTime(gain * 0.7, time + Math.max(dur - rel, atk + 0.06));
    env.gain.linearRampToValueAtTime(0, time + dur);
    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  },

  uprightBass(ctx, freq, time, dur, gain, out) {
    const atk = 0.02, rel = 0.3;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + atk);
    env.gain.linearRampToValueAtTime(gain * 0.6, time + atk + 0.15);
    env.gain.setValueAtTime(gain * 0.6, time + Math.max(dur - rel, atk + 0.16));
    env.gain.linearRampToValueAtTime(0, time + dur);
    env.connect(out);
    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = freq;
    tri.connect(env);
    tri.start(time);
    tri.stop(time + dur + 0.05);
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.value = freq / 2;
    subG.gain.value = 0.3;
    sub.connect(subG);
    subG.connect(env);
    sub.start(time);
    sub.stop(time + dur + 0.05);
  },

  clarinet(ctx, freq, time, dur, gain, out) {
    const atk = 0.03, rel = 0.15;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2000;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + atk);
    env.gain.setValueAtTime(gain * 0.85, time + atk + 0.05);
    env.gain.setValueAtTime(gain * 0.85, time + Math.max(dur - rel, atk + 0.06));
    env.gain.linearRampToValueAtTime(0, time + dur);
    filter.connect(env);
    env.connect(out);
    [
      { ratio: 1, amp: 0.5 },
      { ratio: 3, amp: 0.35 },
      { ratio: 5, amp: 0.15 },
      { ratio: 7, amp: 0.05 },
    ].forEach(p => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * p.ratio;
      g.gain.value = p.amp;
      osc.connect(g);
      g.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
  },

  accordion(ctx, freq, time, dur, gain, out) {
    const atk = 0.05, rel = 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + atk);
    env.gain.setValueAtTime(gain * 0.8, time + atk + 0.05);
    env.gain.setValueAtTime(gain * 0.8, time + Math.max(dur - rel, atk + 0.06));
    env.gain.linearRampToValueAtTime(0, time + dur);
    filter.connect(env);
    env.connect(out);
    [-5, 5].forEach(detune => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      g.gain.value = 0.5;
      osc.connect(g);
      g.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
  },
};

export function playNote(name, ctx, freq, time, dur, gain, out) {
  const fn = instruments[name];
  if (fn) fn(ctx, freq, time, dur, gain, out);
}
