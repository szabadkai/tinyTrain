// reactions.js — Event bus + proximity scanner + delight scheduler

import { trackSpaceDistance, getTotalLength } from './track.js';
import { createConfettiBurst, createSparkleBurst } from './particles.js';
import { playReactionSound } from './audio.js';

// ── Event bus ──────────────────────────────────────────────────────────────────
const _listeners = {};

export function on(evt, fn) {
  (_listeners[evt] ??= []).push(fn);
}
export function off(evt, fn) {
  if (_listeners[evt]) _listeners[evt] = _listeners[evt].filter(f => f !== fn);
}
export function emit(evt, data) {
  (_listeners[evt] ?? []).forEach(f => f(data));
}

// ── Proximity state ────────────────────────────────────────────────────────────
let _scene    = null;
let _train    = null;
let _objects  = [];
let _animals  = [];

// Delight scheduler
let _timeSinceDelight = 0;
let _nextDelightIn    = _randDelight();

function _randDelight() { return 5 + Math.random() * 10; }

export function initReactions(scene, train, objects, animals) {
  _scene   = scene;
  _train   = train;
  _objects = objects;
  _animals = animals;

  // Whistle → propagate to nearby objects & animals
  on('whistle', ({ trainT }) => {
    const totalLen = getTotalLength();
    _objects.forEach(obj => {
      const worldDist = trackSpaceDistance(trainT, obj.trackT) * totalLen;
      if (worldDist < 15 && obj.onWhistle) obj.onWhistle();
    });
    _animals.forEach(animal => {
      const worldDist = trackSpaceDistance(trainT, animal.trackT) * totalLen;
      if (worldDist < 15) animal.forceReact();
    });
  });

  // Horn → propagate to nearby objects & animals (same radius as whistle)
  on('horn', ({ trainT }) => {
    const totalLen = getTotalLength();
    _objects.forEach(obj => {
      const worldDist = trackSpaceDistance(trainT, obj.trackT) * totalLen;
      if (worldDist < 15 && obj.onWhistle) obj.onWhistle();
    });
    _animals.forEach(animal => {
      const worldDist = trackSpaceDistance(trainT, animal.trackT) * totalLen;
      if (worldDist < 15) animal.forceReact();
    });
  });
}

export function scan(dt) {
  if (!_train) return;
  const trainT   = _train.t;
  const totalLen = getTotalLength();
  if (totalLen === 0) return;

  // ── Objects ──────────────────────────────────────────────────────────────
  _objects.forEach(obj => {
    const worldDist = trackSpaceDistance(trainT, obj.trackT) * totalLen;
    if (worldDist < obj.enterRadius && !obj.active) {
      obj.active = true;
      if (obj.onApproach) obj.onApproach(worldDist);
    } else if (worldDist >= obj.leaveRadius && obj.active) {
      obj.active = false;
      if (obj.onLeave) obj.onLeave();
    }
  });

  // ── Animals ──────────────────────────────────────────────────────────────
  _animals.forEach(animal => {
    const worldDist = trackSpaceDistance(trainT, animal.trackT) * totalLen;
    animal.update(dt, worldDist, trainT);
  });

  // ── Delight scheduler ─────────────────────────────────────────────────────
  _timeSinceDelight += dt;
  if (_timeSinceDelight >= _nextDelightIn) {
    _timeSinceDelight = 0;
    _nextDelightIn    = _randDelight();
    _triggerRandomDelight();
  }
}

function _triggerRandomDelight() {
  if (!_scene || !_train) return;

  // Pick a random object to explode with joy
  const candidates = [..._objects, ..._animals];
  if (candidates.length === 0) return;
  const target = candidates[Math.floor(Math.random() * candidates.length)];

  // Confetti at train position
  createConfettiBurst(_scene, _train.position);
  playReactionSound('delight');

  // Also poke the target's whistle reaction
  if (target.onWhistle) target.onWhistle();
  else if (target.forceReact) target.forceReact();

  emit('delight', {});
}

export function getNearbyAnimals(trainT, radius) {
  const totalLen = getTotalLength();
  if (totalLen === 0) return [];
  return _animals
    .filter(a => trackSpaceDistance(trainT, a.trackT) * totalLen < radius)
    .map(a => ({ type: a.type, trackT: a.trackT }));
}
