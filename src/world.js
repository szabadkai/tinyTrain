// world.js — Sunny Meadows terrain, sky, sun, hills, and weather toggle

import * as BABYLON from 'babylonjs';
import { createRainSystem } from './particles.js';
import { setWeather }       from './audio.js';

let _rainSystem  = null;
let _isRaining   = false;
let _sunMesh     = null;
let _scene_ref   = null;
let _ambientLight = null;
let _sunLight    = null;

export function createWorld(scene) {
  _scene_ref = scene;

  // ── Sky colour ─────────────────────────────────────────────────────────────
  scene.clearColor = new BABYLON.Color4(0.53, 0.81, 0.98, 1);

  // ── Fog (atmospheric depth) ───────────────────────────────────────────────
  scene.fogMode    = BABYLON.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.012;
  scene.fogColor   = new BABYLON.Color3(0.55, 0.78, 0.95);

  // ── Hemisphere + directional lights ──────────────────────────────────────
  _ambientLight = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
  _ambientLight.intensity   = 0.85;
  _ambientLight.diffuse     = new BABYLON.Color3(1,    0.97, 0.88);
  _ambientLight.groundColor = new BABYLON.Color3(0.38, 0.60, 0.30);

  _sunLight = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.6, -1, -0.4), scene);
  _sunLight.intensity     = 0.7;
  _sunLight.diffuse       = new BABYLON.Color3(1, 0.96, 0.82);
  _sunLight.specularColor = new BABYLON.Color3(0.4, 0.38, 0.28);

  // ── Shadow generator (PCF soft shadows) ──────────────────────────────────
  const shadowGen = new BABYLON.ShadowGenerator(1024, _sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias      = 0.005;
  shadowGen.normalBias = 0.02;

  // ── Ground ────────────────────────────────────────────────────────────────
  const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: 100, height: 100, subdivisions: 4 }, scene);
  const groundMat = new BABYLON.StandardMaterial('groundMat', scene);
  groundMat.diffuseColor  = new BABYLON.Color3(0.38, 0.72, 0.28);
  groundMat.specularColor = new BABYLON.Color3(0.08, 0.08, 0.06);
  groundMat.specularPower = 48;
  // Fresnel rim on ground
  groundMat.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  groundMat.emissiveFresnelParameters.bias  = 0.04;
  groundMat.emissiveFresnelParameters.power = 3;
  groundMat.emissiveFresnelParameters.leftColor  = new BABYLON.Color3(0.12, 0.22, 0.08);
  groundMat.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();
  ground.material = groundMat;
  ground.position.y = -0.05;
  ground.receiveShadows = true;

  // ── Sun sphere ────────────────────────────────────────────────────────────
  _sunMesh = BABYLON.MeshBuilder.CreateSphere('sunSphere', { diameter: 4, segments: 20 }, scene);
  const sunMat = new BABYLON.StandardMaterial('sunMat', scene);
  sunMat.emissiveColor = new BABYLON.Color3(1, 0.92, 0.25);
  sunMat.specularColor = new BABYLON.Color3(0, 0, 0);
  _sunMesh.material = sunMat;
  _sunMesh.position.set(35, 28, 35);

  // Sun glow rings
  for (let i = 1; i <= 3; i++) {
    const ring = BABYLON.MeshBuilder.CreateTorus(`sunRing${i}`, {
      diameter: 4 + i * 1.4,
      thickness: 0.12,
      tessellation: 24
    }, scene);
    const rm = new BABYLON.StandardMaterial(`srm${i}`, scene);
    rm.emissiveColor = new BABYLON.Color3(1, 0.85, 0.3);
    rm.alpha = 0.25 - i * 0.06;
    ring.material = rm;
    ring.position = _sunMesh.position.clone();
  }

  // ── Backdrop hills ────────────────────────────────────────────────────────
  const hillData = [
    { pos: [-42,  0, -30], scale: [14, 6, 12] },
    { pos: [ 40,  0, -35], scale: [12, 5, 10] },
    { pos: [-38,  0,  32], scale: [10, 4.5, 10] },
    { pos: [ 42,  0,  28], scale: [13, 5.5, 11] },
    { pos: [  0,  0, -48], scale: [18, 7, 12] },
  ];
  const hillMat = new BABYLON.StandardMaterial('hillMat', scene);
  hillMat.diffuseColor  = new BABYLON.Color3(0.32, 0.65, 0.22);
  hillMat.specularColor = new BABYLON.Color3(0.06, 0.06, 0.04);
  hillMat.specularPower = 48;
  hillMat.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  hillMat.emissiveFresnelParameters.bias  = 0.04;
  hillMat.emissiveFresnelParameters.power = 3;
  hillMat.emissiveFresnelParameters.leftColor  = new BABYLON.Color3(0.10, 0.20, 0.07);
  hillMat.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();

  hillData.forEach(({ pos, scale }, i) => {
    const hill = BABYLON.MeshBuilder.CreateSphere(`hill${i}`, { diameter: 1, segments: 16 }, scene);
    hill.scaling.set(...scale);
    hill.position.set(...pos);
    hill.material = hillMat;
  });

  // ── Scattered flowers (decorative, no reactivity) ─────────────────────────
  _scatterFlowers(scene, 60);

  // ── Rain system (starts inactive) ─────────────────────────────────────────
  _rainSystem = createRainSystem(scene);

  return { toggleWeather, shadowGen };
}

function _scatterFlowers(scene, count) {
  const colors = [
    new BABYLON.Color3(1, 0.3, 0.5),
    new BABYLON.Color3(1, 0.8, 0.2),
    new BABYLON.Color3(0.6, 0.3, 1),
    new BABYLON.Color3(1, 0.5, 0.2),
    new BABYLON.Color3(0.3, 0.8, 1),
  ];

  // Avoid the centre where the track is — place flowers in an outer ring
  for (let i = 0; i < count; i++) {
    const angle  = Math.random() * Math.PI * 2;
    const radius = 32 + Math.random() * 14;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Stem
    const stem = BABYLON.MeshBuilder.CreateCylinder(`fs${i}`, { diameter: 0.06, height: 0.4, tessellation: 6 }, _scene_ref);
    stem.position.set(x, 0.2, z);
    const stemMat = new BABYLON.StandardMaterial(`fsm${i}`, _scene_ref);
    stemMat.diffuseColor = new BABYLON.Color3(0.2, 0.6, 0.15);
    stem.material = stemMat;

    // Head
    const head = BABYLON.MeshBuilder.CreateSphere(`fh${i}`, { diameter: 0.22, segments: 10 }, _scene_ref);
    head.position.set(x, 0.55, z);
    const headMat = new BABYLON.StandardMaterial(`fhm${i}`, _scene_ref);
    headMat.diffuseColor = colors[Math.floor(Math.random() * colors.length)];
    head.material = headMat;
  }
}

export function toggleWeather() {
  _isRaining = !_isRaining;
  setWeather(_isRaining);

  if (_isRaining) {
    _rainSystem.ps.start();
    if (_ambientLight) {
      _ambientLight.intensity = 0.5;
      _ambientLight.diffuse   = new BABYLON.Color3(0.7, 0.75, 0.85);
    }
    _scene_ref.clearColor = new BABYLON.Color4(0.42, 0.52, 0.68, 1);
    _scene_ref.fogColor   = new BABYLON.Color3(0.44, 0.54, 0.66);
  } else {
    _rainSystem.ps.stop();
    if (_ambientLight) {
      _ambientLight.intensity = 0.85;
      _ambientLight.diffuse   = new BABYLON.Color3(1, 0.97, 0.88);
    }
    _scene_ref.clearColor = new BABYLON.Color4(0.53, 0.81, 0.98, 1);
    _scene_ref.fogColor   = new BABYLON.Color3(0.55, 0.78, 0.95);
  }
}
