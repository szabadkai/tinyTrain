// world.js — Sunny Meadows terrain, sky, sun, hills, biomes, and weather toggle

import * as BABYLON from 'babylonjs';
import { createRainSystem } from './particles.js';
import { setWeather }       from './audio.js';

let _rainSystem  = null;
let _isRaining   = false;
let _sunMesh     = null;
let _scene_ref   = null;
let _ambientLight = null;
let _sunLight    = null;
let _stormCloudRoot = null;
let _lightningLight = null;
let _puddles = [];
let _weatherMix = 0;
let _weatherTarget = 0;
let _weatherTime = 0;
let _nextLightning = 0;

const WORLD_SIZE = 110;
const SNOW_EDGE = -24;
const DESERT_EDGE = 24;
const TRANSITION_WIDTH = 16;

const BIOME_COLORS = {
  snow: new BABYLON.Color3(0.88, 0.94, 0.98),
  meadow: new BABYLON.Color3(0.38, 0.72, 0.28),
  desert: new BABYLON.Color3(0.86, 0.68, 0.36),
};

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

  // ── Shadow generator ─────────────────────────────────────────────────────
  const shadowGen = new BABYLON.ShadowGenerator(512, _sunLight);
  shadowGen.usePercentageCloserFiltering = false;
  shadowGen.usePoissonSampling = true;
  shadowGen.filteringQuality = BABYLON.ShadowGenerator.QUALITY_LOW;
  shadowGen.bias      = 0.005;
  shadowGen.normalBias = 0.02;

  // ── Ground ────────────────────────────────────────────────────────────────
  _createBiomeGround(scene);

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
  hillData.forEach(({ pos, scale }, i) => {
    const hill = BABYLON.MeshBuilder.CreateSphere(`hill${i}`, { diameter: 1, segments: 16 }, scene);
    hill.scaling.set(...scale);
    hill.position.set(...pos);
    hill.material = _makeHillMaterial(scene, `hillMat${i}`, _biomeColorAt(pos[0], pos[2], 0.25));
  });

  // ── Full-map biome details ────────────────────────────────────────────────
  _createBiomeDetails(scene, shadowGen);

  // ── Rain system (starts inactive) ─────────────────────────────────────────
  _rainSystem = createRainSystem(scene);
  _createWeatherDetails(scene);
  scene.registerBeforeRender(() => _updateWeather(scene.getEngine().getDeltaTime() / 1000));

  return { toggleWeather, shadowGen };
}

function _makeMaterial(scene, name, color, specular = new BABYLON.Color3(0.08, 0.08, 0.06), alpha) {
  const material = new BABYLON.StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.specularColor = specular;
  material.specularPower = 48;
  if (alpha !== undefined) material.alpha = alpha;
  return material;
}

function _smoothstep(edge0, edge1, value) {
  const x = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}

function _biomeBoundaryOffset(z) {
  return Math.sin(z * 0.18) * 3.2 + Math.sin(z * 0.43 + 1.8) * 1.35;
}

function _biomeColorAt(x, z, variation = 0) {
  const shiftedX = x + _biomeBoundaryOffset(z);
  const snowBlend = 1 - _smoothstep(SNOW_EDGE - TRANSITION_WIDTH, SNOW_EDGE + TRANSITION_WIDTH, shiftedX);
  const desertBlend = _smoothstep(DESERT_EDGE - TRANSITION_WIDTH, DESERT_EDGE + TRANSITION_WIDTH, shiftedX);
  const meadowBlend = Math.max(0, 1 - snowBlend - desertBlend);
  const total = snowBlend + meadowBlend + desertBlend || 1;

  const color = BIOME_COLORS.snow.scale(snowBlend / total)
    .add(BIOME_COLORS.meadow.scale(meadowBlend / total))
    .add(BIOME_COLORS.desert.scale(desertBlend / total));

  if (variation) {
    const shade = (Math.sin(x * 0.67 + z * 0.31) + Math.sin(x * 0.23 - z * 0.58)) * variation;
    return new BABYLON.Color3(
      Math.max(0, Math.min(1, color.r + shade)),
      Math.max(0, Math.min(1, color.g + shade)),
      Math.max(0, Math.min(1, color.b + shade))
    );
  }

  return color;
}

function _createBiomeGround(scene) {
  const ground = BABYLON.MeshBuilder.CreateGround('ground', {
    width: WORLD_SIZE,
    height: WORLD_SIZE,
    subdivisions: 56,
  }, scene);
  ground.position.y = -0.05;
  ground.receiveShadows = true;

  const positions = ground.getVerticesData(BABYLON.VertexBuffer.PositionKind);
  const colors = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const z = positions[i + 2];
    const color = _biomeColorAt(x, z, 0.018);
    colors.push(color.r, color.g, color.b, 1);
  }
  ground.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);

  const groundMat = new BABYLON.StandardMaterial('groundMat', scene);
  groundMat.diffuseColor = BABYLON.Color3.White();
  groundMat.specularColor = new BABYLON.Color3(0.08, 0.08, 0.06);
  groundMat.specularPower = 48;
  groundMat.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  groundMat.emissiveFresnelParameters.bias = 0.04;
  groundMat.emissiveFresnelParameters.power = 3;
  groundMat.emissiveFresnelParameters.leftColor = new BABYLON.Color3(0.10, 0.16, 0.12);
  groundMat.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();
  ground.material = groundMat;
}

function _makeHillMaterial(scene, name, baseColor) {
  const color = new BABYLON.Color3(
    Math.max(0.08, baseColor.r * 0.82),
    Math.max(0.12, baseColor.g * 0.86),
    Math.max(0.10, baseColor.b * 0.82)
  );
  const material = _makeMaterial(scene, name, color, new BABYLON.Color3(0.06, 0.06, 0.04));
  material.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  material.emissiveFresnelParameters.bias = 0.04;
  material.emissiveFresnelParameters.power = 3;
  material.emissiveFresnelParameters.leftColor = color.scale(0.3);
  material.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();
  return material;
}

function _createBiomeDetails(scene, shadowGen) {
  _scatterMeadowFlowers(scene, 46);
  _createDesertDetails(scene, shadowGen);
  _createSnowDetails(scene, shadowGen);
}

function _createDesertDetails(scene, shadowGen) {
  const root = new BABYLON.TransformNode('desertBiomeRoot', scene);
  const duneMat = _makeMaterial(scene, 'duneMat', new BABYLON.Color3(0.94, 0.76, 0.42));
  const cactusMat = _makeMaterial(scene, 'cactusMat', new BABYLON.Color3(0.12, 0.48, 0.27));
  const cactusTopMat = _makeMaterial(scene, 'cactusTopMat', new BABYLON.Color3(0.18, 0.62, 0.34));
  const waterMat = _makeMaterial(
    scene,
    'oasisMat',
    new BABYLON.Color3(0.18, 0.64, 0.78),
    new BABYLON.Color3(0.7, 0.9, 1),
    0.78
  );

  const duneData = [
    [38, 0.15, -32, 5.4, 0.6, 1.55, -0.25],
    [42, 0.12, -8, 4.0, 0.45, 1.2, 0.35],
    [34, 0.1, 18, 3.4, 0.38, 1.0, -0.55],
    [48, 0.14, 31, 4.8, 0.52, 1.35, 0.18],
    [27, 0.1, 41, 3.0, 0.36, 0.95, -0.35],
  ];
  duneData.forEach(([x, y, z, sx, sy, sz, rz], i) => {
    const dune = BABYLON.MeshBuilder.CreateSphere(`dune${i}`, { diameter: 1, segments: 14 }, scene);
    dune.position.set(x, y, z);
    dune.scaling.set(sx, sy, sz);
    dune.rotation.z = rz;
    dune.material = duneMat;
    dune.parent = root;
  });

  const oasis = BABYLON.MeshBuilder.CreateDisc('desertOasis', { radius: 1.7, tessellation: 28 }, scene);
  oasis.rotation.x = Math.PI / 2;
  oasis.position.set(36, 0.015, 6);
  oasis.scaling.set(1.9, 0.9, 1);
  oasis.material = waterMat;
  oasis.parent = root;

  const cactusData = [
    [31, -37, 1.55],
    [44, -24, 1.2],
    [50, -5, 1.0],
    [33, 15, 1.45],
    [47, 22, 1.25],
    [29, 36, 1.1],
    [41, 43, 1.35],
  ];
  cactusData.forEach(([x, z, height], i) => {
    const cactus = BABYLON.MeshBuilder.CreateCylinder(`cactus${i}`, {
      diameter: 0.38,
      height,
      tessellation: 8,
    }, scene);
    cactus.position.set(x, height / 2, z);
    cactus.material = cactusMat;
    cactus.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(cactus);

    const cap = BABYLON.MeshBuilder.CreateSphere(`cactusCap${i}`, { diameter: 0.42, segments: 10 }, scene);
    cap.position.set(x, height + 0.03, z);
    cap.scaling.y = 0.62;
    cap.material = cactusTopMat;
    cap.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(cap);

    if (i !== 2) {
      const arm = BABYLON.MeshBuilder.CreateCylinder(`cactusArm${i}`, {
        diameter: 0.22,
        height: 0.9,
        tessellation: 8,
      }, scene);
      arm.position.set(x + 0.35, height * 0.65, z);
      arm.rotation.z = Math.PI / 2;
      arm.material = cactusMat;
      arm.parent = root;
      if (shadowGen) shadowGen.addShadowCaster(arm);
    }
  });
}

function _createSnowDetails(scene, shadowGen) {
  const root = new BABYLON.TransformNode('snowBiomeRoot', scene);

  const snowMat = _makeMaterial(
    scene,
    'snowBiomeMat',
    new BABYLON.Color3(0.88, 0.94, 0.98),
    new BABYLON.Color3(0.5, 0.58, 0.64)
  );
  const iceMat = _makeMaterial(
    scene,
    'iceMat',
    new BABYLON.Color3(0.54, 0.82, 0.96),
    new BABYLON.Color3(0.86, 0.96, 1),
    0.72
  );
  const trunkMat = _makeMaterial(scene, 'pineTrunkMat', new BABYLON.Color3(0.38, 0.22, 0.12));
  const pineMat = _makeMaterial(scene, 'pineMat', new BABYLON.Color3(0.08, 0.36, 0.28));
  const snowCapMat = _makeMaterial(scene, 'pineSnowMat', new BABYLON.Color3(0.94, 0.98, 1));

  const pond = BABYLON.MeshBuilder.CreateDisc('icePond', { radius: 2.1, tessellation: 30 }, scene);
  pond.rotation.x = Math.PI / 2;
  pond.position.set(-38, 0.012, -7);
  pond.scaling.set(1.65, 0.72, 1);
  pond.material = iceMat;
  pond.parent = root;

  const snowMounds = [
    [-48, -31, 1.7, 0.35, 1.0],
    [-35, -22, 2.5, 0.42, 1.25],
    [-47, -4, 1.9, 0.32, 0.9],
    [-30, 10, 2.4, 0.38, 1.1],
    [-44, 32, 2.0, 0.34, 1.0],
  ];
  snowMounds.forEach(([x, z, sx, sy, sz], i) => {
    const mound = BABYLON.MeshBuilder.CreateSphere(`snowMound${i}`, { diameter: 1, segments: 12 }, scene);
    mound.position.set(x, sy * 0.28, z);
    mound.scaling.set(sx, sy, sz);
    mound.material = snowMat;
    mound.parent = root;
  });

  const trees = [
    [-49, -39, 1.05],
    [-41, -31, 0.92],
    [-29, -34, 1.18],
    [-48, -16, 1.0],
    [-30, -10, 0.95],
    [-43, 8, 1.15],
    [-28, 21, 0.92],
    [-49, 33, 1.05],
    [-36, 42, 1.22],
  ];
  trees.forEach(([x, z, scale], i) => {
    _makeSnowPine(scene, root, shadowGen, trunkMat, pineMat, snowCapMat, x, z, scale, i);
  });
}

function _makeSnowPine(scene, root, shadowGen, trunkMat, pineMat, snowCapMat, x, z, scale, index) {
  const trunk = BABYLON.MeshBuilder.CreateCylinder(`snowPineTrunk${index}`, {
    diameterTop: 0.18 * scale,
    diameterBottom: 0.28 * scale,
    height: 1.1 * scale,
    tessellation: 8,
  }, scene);
  trunk.position.set(x, 0.55 * scale, z);
  trunk.material = trunkMat;
  trunk.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(trunk);

  for (let level = 0; level < 3; level++) {
    const cone = BABYLON.MeshBuilder.CreateCylinder(`snowPineCone${index}_${level}`, {
      diameterTop: 0,
      diameterBottom: (1.65 - level * 0.32) * scale,
      height: 1.1 * scale,
      tessellation: 10,
    }, scene);
    cone.position.set(x, (1.18 + level * 0.58) * scale, z);
    cone.material = pineMat;
    cone.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(cone);

    const snowCap = BABYLON.MeshBuilder.CreateTorus(`snowPineCap${index}_${level}`, {
      diameter: (1.2 - level * 0.22) * scale,
      thickness: 0.08 * scale,
      tessellation: 12,
    }, scene);
    snowCap.position.set(x, (1.62 + level * 0.58) * scale, z);
    snowCap.rotation.x = Math.PI / 2;
    snowCap.material = snowCapMat;
    snowCap.parent = root;
  }
}

function _scatterMeadowFlowers(scene, count) {
  const colors = [
    new BABYLON.Color3(1, 0.3, 0.5),
    new BABYLON.Color3(1, 0.8, 0.2),
    new BABYLON.Color3(0.6, 0.3, 1),
    new BABYLON.Color3(1, 0.5, 0.2),
    new BABYLON.Color3(0.3, 0.8, 1),
  ];

  // Keep flowers in the central meadow so desert and snow read as distinct full biomes.
  for (let i = 0; i < count; i++) {
    const x = -13 + Math.random() * 26;
    const z = -47 + Math.random() * 94;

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

function _createWeatherDetails(scene) {
  _stormCloudRoot = new BABYLON.TransformNode('stormCloudRoot', scene);
  _stormCloudRoot.setEnabled(false);

  const cloudMat = new BABYLON.StandardMaterial('stormCloudMat', scene);
  cloudMat.diffuseColor = new BABYLON.Color3(0.30, 0.35, 0.44);
  cloudMat.specularColor = new BABYLON.Color3(0.02, 0.02, 0.03);
  cloudMat.alpha = 0.82;

  const cloudGroups = [
    { pos: [-20, 11, -8], scale: 1.15 },
    { pos: [12, 12, -16], scale: 1.35 },
    { pos: [24, 10, 12], scale: 1.05 },
    { pos: [-10, 12.5, 20], scale: 1.2 },
  ];

  cloudGroups.forEach(({ pos, scale }, groupIndex) => {
    const group = new BABYLON.TransformNode(`stormCloudGroup${groupIndex}`, scene);
    group.position.set(...pos);
    group.parent = _stormCloudRoot;

    for (let i = 0; i < 5; i++) {
      const puff = BABYLON.MeshBuilder.CreateSphere(`stormPuff${groupIndex}_${i}`, {
        diameter: (2.8 + i * 0.25) * scale,
        segments: 12,
      }, scene);
      puff.position.set((i - 2) * 1.2 * scale, Math.sin(i) * 0.25, (i % 2) * 0.7 * scale);
      puff.scaling.y = 0.42;
      puff.material = cloudMat;
      puff.parent = group;
    }
  });

  const puddleMat = new BABYLON.StandardMaterial('puddleMat', scene);
  puddleMat.diffuseColor = new BABYLON.Color3(0.28, 0.48, 0.68);
  puddleMat.emissiveColor = new BABYLON.Color3(0.04, 0.08, 0.11);
  puddleMat.specularColor = new BABYLON.Color3(0.75, 0.85, 0.95);
  puddleMat.specularPower = 96;
  puddleMat.alpha = 0;

  const puddlePositions = [
    [-18, -0.025, 12, 1.4, 0.55],
    [10, -0.024, 16, 1.1, 0.45],
    [23, -0.023, -10, 1.3, 0.50],
    [-13, -0.022, -15, 1.0, 0.38],
    [4, -0.021, -23, 1.5, 0.52],
  ];

  _puddles = puddlePositions.map(([x, y, z, sx, sz], i) => {
    const puddle = BABYLON.MeshBuilder.CreateDisc(`puddle${i}`, { radius: 1, tessellation: 24 }, scene);
    puddle.rotation.x = Math.PI / 2;
    puddle.position.set(x, y, z);
    puddle.scaling.set(sx, sz, 1);
    puddle.material = puddleMat.clone(`puddleMat${i}`);

    const ripple = BABYLON.MeshBuilder.CreateTorus(`puddleRipple${i}`, {
      diameter: 1.1,
      thickness: 0.025,
      tessellation: 24,
    }, scene);
    ripple.rotation.x = Math.PI / 2;
    ripple.position.set(x, y + 0.01, z);
    ripple.scaling.set(sx, 1, sz);
    ripple.material = puddle.material.clone(`puddleRippleMat${i}`);
    ripple.material.alpha = 0;

    return { puddle, ripple, phase: Math.random() * Math.PI * 2 };
  });

  _lightningLight = new BABYLON.PointLight('lightning', new BABYLON.Vector3(-12, 18, -12), scene);
  _lightningLight.diffuse = new BABYLON.Color3(0.75, 0.86, 1);
  _lightningLight.intensity = 0;
  _lightningLight.range = 55;
}

function _updateWeather(dt) {
  if (!_scene_ref) return;

  _weatherTime += dt;
  _weatherMix += (_weatherTarget - _weatherMix) * Math.min(1, dt * 1.8);

  const sunnySky = new BABYLON.Color4(0.53, 0.81, 0.98, 1);
  const rainySky = new BABYLON.Color4(0.36, 0.43, 0.55, 1);
  const sunnyFog = new BABYLON.Color3(0.55, 0.78, 0.95);
  const rainyFog = new BABYLON.Color3(0.36, 0.42, 0.52);

  _scene_ref.clearColor = BABYLON.Color4.Lerp(sunnySky, rainySky, _weatherMix);
  _scene_ref.fogColor = BABYLON.Color3.Lerp(sunnyFog, rainyFog, _weatherMix);
  _scene_ref.fogDensity = 0.012 + _weatherMix * 0.012;

  if (_ambientLight) {
    _ambientLight.intensity = 0.85 - _weatherMix * 0.35;
    _ambientLight.diffuse = BABYLON.Color3.Lerp(
      new BABYLON.Color3(1, 0.97, 0.88),
      new BABYLON.Color3(0.62, 0.68, 0.78),
      _weatherMix
    );
  }

  if (_sunLight) {
    _sunLight.intensity = 0.7 - _weatherMix * 0.35;
  }

  if (_stormCloudRoot) {
    const visible = _weatherMix > 0.03;
    _stormCloudRoot.setEnabled(visible);
    if (visible) {
      _stormCloudRoot.position.x = Math.sin(_weatherTime * 0.18) * 1.8;
      _stormCloudRoot.position.z = Math.cos(_weatherTime * 0.13) * 1.2;
      _stormCloudRoot.getChildMeshes().forEach((mesh) => {
        if (mesh.material) mesh.material.alpha = 0.82 * _weatherMix;
      });
    }
  }

  _puddles.forEach(({ puddle, ripple, phase }) => {
    const pulse = (Math.sin(_weatherTime * 2.4 + phase) + 1) * 0.5;
    puddle.material.alpha = _weatherMix * (0.35 + pulse * 0.08);
    ripple.material.alpha = _weatherMix * (0.25 - pulse * 0.16);
    ripple.scaling.x = puddle.scaling.x * (0.7 + pulse * 0.45);
    ripple.scaling.z = puddle.scaling.y * (0.7 + pulse * 0.45);
  });

  if (_lightningLight) {
    _lightningLight.intensity *= Math.pow(0.015, dt);
    if (_isRaining && _weatherTime > _nextLightning) {
      _lightningLight.position.set(-28 + Math.random() * 56, 18 + Math.random() * 8, -28 + Math.random() * 56);
      _lightningLight.intensity = 0.8 + Math.random() * 0.9;
      _nextLightning = _weatherTime + 6 + Math.random() * 8;
    }
  }
}

export function toggleWeather() {
  _isRaining = !_isRaining;
  _weatherTarget = _isRaining ? 1 : 0;
  setWeather(_isRaining);

  if (_isRaining) {
    _rainSystem.ps.start();
    _nextLightning = _weatherTime + 2 + Math.random() * 4;
  } else {
    _rainSystem.ps.stop();
    if (_lightningLight) _lightningLight.intensity = 0;
  }
}
