// main.js — Scene bootstrap and game loop

import * as BABYLON from 'babylonjs';
import { createTrack }    from './track.js';
import { createTrain, MAX_SPEED } from './train.js';
import { createWorld, toggleWeather } from './world.js';
import { createObjects }  from './objects.js';
import { createAnimals }  from './animals.js';
import { initInput, poll }from './input.js';
import { initReactions, scan } from './reactions.js';

// ── Engine + Scene ─────────────────────────────────────────────────────────────
const canvas = document.getElementById('renderCanvas');
const engine = new BABYLON.Engine(canvas, true, {
  preserveDrawingBuffer: true,
  stencil: true,
  adaptToDeviceRatio: true,
});

const scene = new BABYLON.Scene(engine);
scene.gravity    = new BABYLON.Vector3(0, -9.81, 0);
scene.clearColor = new BABYLON.Color4(0.53, 0.81, 0.98, 1);

// ── Camera ────────────────────────────────────────────────────────────────────
const camera = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, Math.PI / 3.2, 18, BABYLON.Vector3.Zero(), scene);
camera.lowerRadiusLimit = 10;
camera.upperRadiusLimit = 28;
camera.lowerBetaLimit   = 0.3;
camera.upperBetaLimit   = 1.35;
camera.wheelPrecision   = 50;
// Don't attach control — camera follows the train automatically

// ── Build world ────────────────────────────────────────────────────────────────
const { toggleWeather: _tw, shadowGen } = createWorld(scene);
const track   = createTrack(scene);
const train   = createTrain(scene, shadowGen);
const objects = createObjects(scene, track, shadowGen);
const animals = createAnimals(scene, shadowGen);

// ── GlowLayer (sun + rainbow arches) ──────────────────────────────────────────
const gl = new BABYLON.GlowLayer('glow', scene, {
  blurKernelSize: 32,
  mainTextureFixedSize: 512,
});
gl.intensity = 0.6;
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

// ── Bloom pipeline ────────────────────────────────────────────────────────────
const pipeline = new BABYLON.DefaultRenderingPipeline('pipe', true, scene, [camera]);
pipeline.bloomEnabled   = true;
pipeline.bloomThreshold = 0.7;
pipeline.bloomWeight    = 0.15;
pipeline.bloomKernel    = 48;
pipeline.bloomScale     = 0.5;

// ── Wire systems ──────────────────────────────────────────────────────────────
initReactions(scene, train, objects, animals);
initInput(train, toggleWeather);

// ── Game loop ─────────────────────────────────────────────────────────────────
let lastTime = performance.now();

scene.registerBeforeRender(() => {
  const now = performance.now();
  const dt  = Math.min((now - lastTime) / 1000, 0.05); // cap at 50ms
  lastTime  = now;

  poll(dt);
  train.update(dt);
  scan(dt);

  // Camera smoothly follows train
  const trainPos = train.position;
  camera.target = BABYLON.Vector3.Lerp(camera.target, trainPos, Math.min(1, dt * 4));

  // Speed-reactive camera: pull back when going fast
  const speedFraction = Math.min(1, Math.abs(train.speed) / MAX_SPEED);
  const targetRadius = 15 + speedFraction * 6; // 15 (stopped) → 21 (max speed)
  camera.radius += (targetRadius - camera.radius) * Math.min(1, dt * 3);
});

// ── Render loop ───────────────────────────────────────────────────────────────
engine.runRenderLoop(() => scene.render());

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
