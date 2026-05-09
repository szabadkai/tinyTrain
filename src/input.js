// input.js — Unified keyboard + Gamepad API input
// Calls trainController methods directly; no event bus overhead.

import { CRUISE_SPEED, MAX_SPEED, MIN_SPEED } from './train.js';

const keys = new Set();
let trainCtrl = null;
let weatherCb = null;
let bedtimeCb = null;

// Debounce flags (one trigger per press, not continuous)
let whistlePressed  = false;
let weatherPressed  = false;
let hornPressed     = false;
let headlightPressed= false;
let wavePressed     = false;
let bedtimePressed  = false;

export function initInput(train, onWeatherToggle, onBedtimeToggle) {
  trainCtrl = train;
  weatherCb = onWeatherToggle;
  bedtimeCb = onBedtimeToggle;

  window.addEventListener('keydown', e => {
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'Enter') whistlePressed = false;
    if (e.code === 'KeyW') weatherPressed = false;
    if (e.code === 'KeyE') hornPressed = false;
    if (e.code === 'KeyQ') headlightPressed = false;
    if (e.code === 'KeyF') wavePressed = false;
    if (e.code === 'KeyB') bedtimePressed = false;
  });
}

export function poll(dt) {
  if (!trainCtrl) return;

  // ── Speed control (keyboard: incremental) ─────────────────────────────────
  const accel = 5 * dt;
  if (keys.has('ArrowUp') || keys.has('KeyS') || keys.has('Numpad8')) {
    trainCtrl.accelerate(accel);
  } else if (keys.has('ArrowDown') || keys.has('KeyX') || keys.has('Numpad2')) {
    trainCtrl.accelerate(-accel);
  } else {
    trainCtrl.coast(dt);
  }

  // ── Whistle (Space / Enter / Z) ────────────────────────────────────────────
  if ((keys.has('Space') || keys.has('Enter') || keys.has('KeyZ')) && !whistlePressed) {
    whistlePressed = true;
    trainCtrl.whistle();
  }

  // ── Horn (E) ───────────────────────────────────────────────────────────────
  if (keys.has('KeyE') && !hornPressed) {
    hornPressed = true;
    trainCtrl.horn();
  }

  // ── Headlight (Q) ──────────────────────────────────────────────────────────
  if (keys.has('KeyQ') && !headlightPressed) {
    headlightPressed = true;
    trainCtrl.toggleHeadlight();
  }

  // ── Wave (F) ───────────────────────────────────────────────────────────────
  if (keys.has('KeyF') && !wavePressed) {
    wavePressed = true;
    trainCtrl.wave();
  }

  // ── Weather toggle (W) ─────────────────────────────────────────────────────
  if (keys.has('KeyW') && !weatherPressed) {
    weatherPressed = true;
    if (weatherCb) weatherCb();
  }

  // ── Bedtime toggle (B) ────────────────────────────────────────────────────
  if (keys.has('KeyB') && !bedtimePressed) {
    bedtimePressed = true;
    if (bedtimeCb) bedtimeCb();
  }

  // ── Gamepad ────────────────────────────────────────────────────────────────
  _pollGamepad(dt);
}

function _pollGamepad(dt) {
  const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of gamepads) {
    if (!gp) continue;

    // Left stick Y axis (index 1): -1 = up/forward, +1 = down/back
    // Direct mapping: stick position → target speed (immediate feel)
    const axisY = gp.axes[1] || 0;
    if (Math.abs(axisY) > 0.12) {
      const stickFraction = -axisY; // forward = positive
      let target;
      if (stickFraction >= 0) {
        target = CRUISE_SPEED + stickFraction * (MAX_SPEED - CRUISE_SPEED);
      } else {
        target = CRUISE_SPEED + stickFraction * (CRUISE_SPEED - MIN_SPEED);
      }
      trainCtrl.setTargetSpeed(target);
    } else {
      trainCtrl.coast(dt);
    }

    // A button (index 0) — whistle
    const aBtn = gp.buttons[0]?.pressed;
    if (aBtn && !whistlePressed) {
      whistlePressed = true;
      trainCtrl.whistle();
    } else if (!aBtn) {
      whistlePressed = false;
    }

    // B button (index 1) — confetti horn
    const bBtn = gp.buttons[1]?.pressed;
    if (bBtn && !hornPressed) {
      hornPressed = true;
      trainCtrl.horn();
    } else if (!bBtn) {
      hornPressed = false;
    }

    // X button (index 2) — headlight toggle
    const xBtn = gp.buttons[2]?.pressed;
    if (xBtn && !headlightPressed) {
      headlightPressed = true;
      trainCtrl.toggleHeadlight();
    } else if (!xBtn) {
      headlightPressed = false;
    }

    // Y button (index 3) — weather toggle
    const yBtn = gp.buttons[3]?.pressed;
    if (yBtn && !weatherPressed) {
      weatherPressed = true;
      if (weatherCb) weatherCb();
    } else if (!yBtn) {
      weatherPressed = false;
    }

    // RB (index 5) — wave / celebrate
    const rbBtn = gp.buttons[5]?.pressed;
    if (rbBtn && !wavePressed) {
      wavePressed = true;
      trainCtrl.wave();
    } else if (!rbBtn) {
      wavePressed = false;
    }
  }
}
