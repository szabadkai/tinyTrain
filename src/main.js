// main.js — Scene bootstrap and game loop

import * as BABYLON from 'babylonjs';
import { createTrack }    from './track.js';
import { createTrain, MAX_SPEED } from './train.js';
import { createWorld, toggleWeather } from './world.js';
import { createObjects }  from './objects.js';
import { createAnimals }  from './animals.js';
import { initInput, poll }from './input.js';
import { initReactions, scan, on, getNearbyAnimals } from './reactions.js';
import { initTrainEditor } from './editor.js';
import { getAudioContext, getCompressor } from './audio.js';
import { createMusicManager } from './music.js';

// ── Engine + Scene ─────────────────────────────────────────────────────────────
const canvas = document.getElementById('renderCanvas');
const fpsMeter = document.getElementById('fps-meter');
const RENDER_SCALE = 0.75;
const engine = new BABYLON.Engine(canvas, true, {
  preserveDrawingBuffer: false,
  stencil: false,
  adaptToDeviceRatio: false,
});
engine.setHardwareScalingLevel(1 / RENDER_SCALE);

const scene = new BABYLON.Scene(engine);
scene.gravity    = new BABYLON.Vector3(0, -9.81, 0);
scene.clearColor = new BABYLON.Color4(0.53, 0.81, 0.98, 1);
scene.skipPointerMovePicking = true;

// ── Camera ────────────────────────────────────────────────────────────────────
const camera = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, Math.PI / 3.2, 18, BABYLON.Vector3.Zero(), scene);
camera.lowerRadiusLimit = 10;
camera.upperRadiusLimit = 28;
camera.lowerBetaLimit   = 0.3;
camera.upperBetaLimit   = 1.35;
camera.wheelPrecision   = 50;
// Don't attach control — camera follows the train automatically
let builderActive = false;

// ── Build world ────────────────────────────────────────────────────────────────
const { toggleWeather: _tw, shadowGen } = createWorld(scene);
const track   = createTrack(scene);
const train   = createTrain(scene, shadowGen);
const objects = createObjects(scene, track, shadowGen);
const animals = createAnimals(scene, shadowGen);

// ── GlowLayer (sun + rainbow arches) ──────────────────────────────────────────
const gl = new BABYLON.GlowLayer('glow', scene, {
  blurKernelSize: 16,
  mainTextureFixedSize: 256,
});
gl.intensity = 0.35;
gl.customEmissiveColorSelector = (mesh, _subMesh, _material, result) => {
  if (mesh.name === 'sunSphere')           { result.set(1, 0.92, 0.25, 1); return; }
  if (mesh.name.startsWith('sunRing'))     { result.set(1, 0.85, 0.3, 0.4); return; }
  if (mesh.name.startsWith('arch') && _material && _material.alpha > 0.1) {
    const c = _material.diffuseColor || new BABYLON.Color3(1, 1, 1);
    result.set(c.r, c.g, c.b, 0.5);
    return;
  }
  result.set(0, 0, 0, 0);
};

// ── Wire systems ──────────────────────────────────────────────────────────────
initReactions(scene, train, objects, animals);

let music = null;
let _isBedtime = false;

initInput(train, toggleWeather, () => {
  _isBedtime = !_isBedtime;
  if (music) music.setBedtime(_isBedtime);
});

on('whistle', ({ trainT }) => {
  if (music) music.onWhistle(getNearbyAnimals(trainT, 15));
});
const trainEditor = initTrainEditor(train, {
  onBuilderModeChange(active) {
    builderActive = active;
    document.body.classList.toggle('builder-mode', active);
    train.setBuilderMode?.(active);
    if (active) {
      camera.lowerRadiusLimit = 4.8;
      camera.upperRadiusLimit = 14;
      camera.attachControl(canvas, true);
      camera.radius = 5.8;
      camera.beta = Math.PI / 3.4;
    } else {
      camera.detachControl(canvas);
      camera.lowerRadiusLimit = 10;
      camera.upperRadiusLimit = 28;
    }
  },
});

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Backquote') return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  trainEditor?.toggle();
}, { capture: true });

// ── Game loop ─────────────────────────────────────────────────────────────────
let lastTime = performance.now();

scene.registerBeforeRender(() => {
  const now = performance.now();
  const dt  = Math.min((now - lastTime) / 1000, 0.05); // cap at 50ms
  lastTime  = now;

  if (!builderActive) poll(dt);
  train.update(dt);
  if (!builderActive) scan(dt);

  if (!music && getAudioContext()) {
    music = createMusicManager(getAudioContext(), getCompressor());
    if (_isBedtime) music.setBedtime(true);
  }
  if (music) {
    music.update(dt, {
      speed: Math.abs(train.speed),
      trainT: train.t,
      nearbyAnimals: getNearbyAnimals(train.t, 15),
    });
  }

  // Camera smoothly follows train
  const trainPos = train.position;
  const cameraTarget = builderActive ? trainPos.add(new BABYLON.Vector3(0, 0.85, 0)) : trainPos;
  camera.target = BABYLON.Vector3.Lerp(camera.target, cameraTarget, Math.min(1, dt * 4));

  // Speed-reactive camera: pull back when going fast
  if (!builderActive) {
    const speedFraction = Math.min(1, Math.abs(train.speed) / MAX_SPEED);
    const targetRadius = 15 + speedFraction * 6; // 15 (stopped) → 21 (max speed)
    camera.radius += (targetRadius - camera.radius) * Math.min(1, dt * 3);
  }
});

// ── FPS meter ─────────────────────────────────────────────────────────────────
let fpsLastUpdate = 0;

function updateFpsMeter(now) {
  if (!fpsMeter || now - fpsLastUpdate < 250) return;
  fpsLastUpdate = now;
  fpsMeter.textContent = `${Math.round(engine.getFps())} FPS`;
}

// ── Render loop ───────────────────────────────────────────────────────────────
engine.runRenderLoop(() => {
  scene.render();
  updateFpsMeter(performance.now());
});

// ── Resize ────────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => engine.resize());

// ── Loading screen ────────────────────────────────────────────────────────────
scene.executeWhenReady(() => {
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 900);
  }

  // Fade out controls hint after 8 seconds
  const hint = document.getElementById('controls-hint');
  if (hint) setTimeout(() => hint.classList.add('fade'), 8000);
});
