// animals.js — 5 animals with proximity FSM and emotional reactions

import * as BABYLON from 'babylonjs';
import { createSparkleBurst } from './particles.js';
import { playReactionSound }  from './audio.js';

const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);

// ── Material helper ──────────────────────────────────────────────────────────
function mat(scene, r, g, b) {
  const m = new BABYLON.StandardMaterial('am' + Math.random(), scene);
  m.diffuseColor  = new BABYLON.Color3(r, g, b);
  m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.12);
  m.specularPower = 48;

  // Fresnel rim glow — painted-toy edge
  m.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  m.emissiveFresnelParameters.bias  = 0.05;
  m.emissiveFresnelParameters.power = 2.5;
  m.emissiveFresnelParameters.leftColor  = new BABYLON.Color3(r * 0.3, g * 0.3, b * 0.3);
  m.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();

  return m;
}

// ── One-shot animation ────────────────────────────────────────────────────────
function anim(mesh, prop, from, to, frames, scene) {
  const an = new BABYLON.Animation(
    'a' + Math.random(), prop, 60,
    BABYLON.Animation.ANIMATIONTYPE_FLOAT,
    BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT
  );
  const ease = new BABYLON.SineEase();
  ease.setEasingMode(BABYLON.EasingFunction.EASINGMODE_EASEINOUT);
  an.setEasingFunction(ease);
  an.setKeys([{ frame: 0, value: from }, { frame: frames, value: to }]);
  mesh.animations = [an];
  return scene.beginAnimation(mesh, 0, frames, false);
}

// ── FSM factory ───────────────────────────────────────────────────────────────
function makeFSM(root, head, scene, trackT) {
  let state     = 'idle';
  let bobPhase  = Math.random() * Math.PI * 2;
  let reactTimer = 0;
  const baseY    = root.position.y;
  const baseRot  = root.rotation.y;

  function forceReact() {
    if (state === 'react') return;
    state = 'react';
    reactTimer = 0;
    _doReact();
  }

  function _doReact() {
    const pos = root.getAbsolutePosition();
    // Jump
    anim(root, 'position.y', baseY, baseY + 0.55, 12, scene).onAnimationEnd = () =>
      anim(root, 'position.y', baseY + 0.55, baseY, 12, scene);
    createSparkleBurst(scene, pos.add(V3(0, 0.8, 0)));
    playReactionSound('animal');
  }

  function update(dt, worldDist, _trainT) {
    bobPhase += dt * 1.8;

    switch (state) {
      case 'idle':
        // Gentle bob
        root.position.y = baseY + Math.sin(bobPhase) * 0.06;
        if (worldDist < 12) state = 'notice';
        break;

      case 'notice':
        root.position.y = baseY + Math.sin(bobPhase) * 0.06;
        if (head) head.rotation.x = -0.25; // look up
        if (worldDist < 6)  { state = 'react'; reactTimer = 0; _doReact(); }
        if (worldDist > 14) { state = 'idle'; if (head) head.rotation.x = 0; }
        break;

      case 'react':
        reactTimer += dt;
        if (reactTimer > 2 && worldDist > 14) state = 'return';
        break;

      case 'return':
        if (head) {
          head.rotation.x = BABYLON.Scalar.Lerp(head.rotation.x, 0, dt * 3);
        }
        root.rotation.y = BABYLON.Scalar.Lerp(root.rotation.y, baseRot, dt * 2);
        if (Math.abs(root.rotation.y - baseRot) < 0.02) state = 'idle';
        break;
    }
  }

  return { update, forceReact };
}

// ── Factory ───────────────────────────────────────────────────────────────────
export function createAnimals(scene, shadowGen) {
  return [
    _makeSheep  (scene, 0.08, V3(-3,  0, 14),  shadowGen),
    _makeBunny  (scene, 0.25, V3(22,  0, 5),   shadowGen),
    _makeDuck   (scene, 0.43, V3(-10, 0, -6),  shadowGen),
    _makeCow    (scene, 0.60, V3(5,   0, -19), shadowGen),
    _makeFrog   (scene, 0.78, V3(-22, 0, 10),  shadowGen),
  ];
}

// ── 1. Sheep ─────────────────────────────────────────────────────────────────
function _makeSheep(scene, trackT, pos, shadowGen) {
  const root = new BABYLON.TransformNode('sheepRoot', scene);
  root.position.copyFrom(pos);
  root.rotation.y = Math.random() * Math.PI * 2;

  const body = BABYLON.MeshBuilder.CreateSphere('shBody', { diameter: 0.85, segments: 14 }, scene);
  body.material = mat(scene, 0.95, 0.95, 0.93);
  body.scaling.set(1, 0.85, 1.15);
  body.position.y = 0.38;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  const head = BABYLON.MeshBuilder.CreateSphere('shHead', { diameter: 0.4, segments: 12 }, scene);
  head.material = mat(scene, 0.92, 0.90, 0.88);
  head.position.set(0, 0.55, 0.5);
  head.parent = root;

  // Legs
  for (let i = 0; i < 4; i++) {
    const lx = (i < 2 ? -0.22 : 0.22);
    const lz = (i % 2 === 0 ? 0.25 : -0.25);
    const leg = BABYLON.MeshBuilder.CreateBox(`shL${i}`, { width: 0.1, height: 0.28, depth: 0.1 }, scene);
    leg.material = mat(scene, 0.25, 0.22, 0.20);
    leg.position.set(lx, 0.14, lz);
    leg.parent = root;
  }

  // Eyes
  const eyeL = BABYLON.MeshBuilder.CreateSphere('shEL', { diameter: 0.08, segments: 10 }, scene);
  eyeL.material = mat(scene, 0.05, 0.05, 0.05);
  eyeL.position.set(-0.1, 0.6, 0.68);
  eyeL.parent = root;
  const eyeR = eyeL.clone('shER');
  eyeR.position.x = 0.1;
  eyeR.parent = root;

  const fsm = makeFSM(root, head, scene, trackT);
  return { type: 'sheep', trackT, ...fsm };
}

// ── 2. Bunny ─────────────────────────────────────────────────────────────────
function _makeBunny(scene, trackT, pos, shadowGen) {
  const root = new BABYLON.TransformNode('bunnyRoot', scene);
  root.position.copyFrom(pos);
  root.rotation.y = Math.random() * Math.PI * 2;

  const body = BABYLON.MeshBuilder.CreateSphere('buBody', { diameter: 0.7, segments: 14 }, scene);
  body.material = mat(scene, 0.92, 0.85, 0.78);
  body.position.y = 0.35;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  const head = BABYLON.MeshBuilder.CreateSphere('buHead', { diameter: 0.42, segments: 12 }, scene);
  head.material = mat(scene, 0.92, 0.85, 0.78);
  head.position.set(0, 0.6, 0.25);
  head.parent = root;

  // Ears
  [[-0.12, 0], [0.12, 0]].forEach(([ex], i) => {
    const ear = BABYLON.MeshBuilder.CreateCylinder(`buEar${i}`, { diameterTop: 0.06, diameterBottom: 0.1, height: 0.55, tessellation: 8 }, scene);
    ear.material = mat(scene, 0.92, 0.85, 0.78);
    ear.position.set(ex, 0.95, 0.22);
    ear.parent = root;
    const innerEar = BABYLON.MeshBuilder.CreateCylinder(`buIE${i}`, { diameterTop: 0.03, diameterBottom: 0.06, height: 0.52, tessellation: 8 }, scene);
    innerEar.material = mat(scene, 0.95, 0.65, 0.65);
    innerEar.position.set(ex, 0.95, 0.22);
    innerEar.parent = root;
  });

  const nose = BABYLON.MeshBuilder.CreateSphere('buNose', { diameter: 0.07, segments: 5 }, scene);
  nose.material = mat(scene, 0.95, 0.5, 0.5);
  nose.position.set(0, 0.58, 0.44);
  nose.parent = root;

  const fsm = makeFSM(root, head, scene, trackT);
  return { type: 'bunny', trackT, ...fsm };
}

// ── 3. Duck ───────────────────────────────────────────────────────────────────
function _makeDuck(scene, trackT, pos, shadowGen) {
  const root = new BABYLON.TransformNode('duckRoot', scene);
  root.position.copyFrom(pos);
  root.rotation.y = Math.random() * Math.PI * 2;

  const body = BABYLON.MeshBuilder.CreateSphere('duBody', { diameter: 0.65, segments: 14 }, scene);
  body.material = mat(scene, 1, 0.9, 0.15);
  body.scaling.set(1, 0.8, 1.15);
  body.position.y = 0.3;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  const head = BABYLON.MeshBuilder.CreateSphere('duHead', { diameter: 0.38, segments: 12 }, scene);
  head.material = mat(scene, 1, 0.9, 0.15);
  head.position.set(0, 0.52, 0.28);
  head.parent = root;

  const beak = BABYLON.MeshBuilder.CreateBox('duBeak', { width: 0.25, height: 0.1, depth: 0.18 }, scene);
  beak.material = mat(scene, 1, 0.55, 0.05);
  beak.position.set(0, 0.5, 0.47);
  beak.parent = root;

  // Tail feather
  const tail = BABYLON.MeshBuilder.CreateBox('duTail', { width: 0.22, height: 0.32, depth: 0.1 }, scene);
  tail.material = mat(scene, 0.95, 0.75, 0.05);
  tail.rotation.x = -0.5;
  tail.position.set(0, 0.42, -0.38);
  tail.parent = root;

  const fsm = makeFSM(root, head, scene, trackT);
  return { type: 'duck', trackT, ...fsm };
}

// ── 4. Cow ────────────────────────────────────────────────────────────────────
function _makeCow(scene, trackT, pos, shadowGen) {
  const root = new BABYLON.TransformNode('cowRoot', scene);
  root.position.copyFrom(pos);
  root.rotation.y = Math.random() * Math.PI * 2;

  const body = BABYLON.MeshBuilder.CreateBox('coBody', { width: 0.9, height: 0.7, depth: 1.4 }, scene);
  body.material = mat(scene, 0.96, 0.94, 0.90);
  body.position.y = 0.55;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  // Spots
  [[-0.3, 0.55, 0.2], [0.2, 0.55, -0.2], [-0.1, 0.55, -0.4]].forEach(([x, y, z], i) => {
    const spot = BABYLON.MeshBuilder.CreateBox(`coS${i}`, { width: 0.3, height: 0.02, depth: 0.3 }, scene);
    spot.material = mat(scene, 0.3, 0.25, 0.22);
    spot.position.set(x, y + 0.36, z);
    spot.parent = root;
  });

  const head = BABYLON.MeshBuilder.CreateBox('coHead', { width: 0.6, height: 0.55, depth: 0.55 }, scene);
  head.material = mat(scene, 0.96, 0.94, 0.90);
  head.position.set(0, 0.65, 0.85);
  head.parent = root;

  const snout = BABYLON.MeshBuilder.CreateCylinder('coSnout', { diameter: 0.3, height: 0.15, tessellation: 12 }, scene);
  snout.material = mat(scene, 0.9, 0.75, 0.72);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.55, 1.15);
  snout.parent = root;

  // Ears
  [[-0.35, 0.95, 0.75], [0.35, 0.95, 0.75]].forEach(([x, y, z], i) => {
    const ear = BABYLON.MeshBuilder.CreateSphere(`coEar${i}`, { diameter: 0.22, segments: 10 }, scene);
    ear.material = mat(scene, 0.96, 0.94, 0.90);
    ear.position.set(x, y, z);
    ear.scaling.y = 0.6;
    ear.parent = root;
  });

  // Legs
  [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(([lx, lz], i) => {
    const leg = BABYLON.MeshBuilder.CreateBox(`coLeg${i}`, { width: 0.18, height: 0.5, depth: 0.18 }, scene);
    leg.material = mat(scene, 0.96, 0.94, 0.90);
    leg.position.set(lx, 0.25, lz);
    leg.parent = root;
  });

  const fsm = makeFSM(root, head, scene, trackT);
  return { type: 'cow', trackT, ...fsm };
}

// ── 5. Frog ───────────────────────────────────────────────────────────────────
function _makeFrog(scene, trackT, pos, shadowGen) {
  const root = new BABYLON.TransformNode('frogRoot', scene);
  root.position.copyFrom(pos);
  root.rotation.y = Math.random() * Math.PI * 2;

  const body = BABYLON.MeshBuilder.CreateSphere('frBody', { diameter: 0.7, segments: 14 }, scene);
  body.material = mat(scene, 0.25, 0.72, 0.28);
  body.scaling.set(1, 0.7, 1);
  body.position.y = 0.24;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  const head = BABYLON.MeshBuilder.CreateSphere('frHead', { diameter: 0.52, segments: 12 }, scene);
  head.material = mat(scene, 0.25, 0.72, 0.28);
  head.scaling.y = 0.72;
  head.position.set(0, 0.35, 0.22);
  head.parent = root;

  // Big eyes on top
  [[-0.2, 0.52, 0.2], [0.2, 0.52, 0.2]].forEach(([x, y, z], i) => {
    const eyeball = BABYLON.MeshBuilder.CreateSphere(`frE${i}`, { diameter: 0.2, segments: 10 }, scene);
    eyeball.material = mat(scene, 0.96, 0.96, 0.96);
    eyeball.position.set(x, y, z);
    eyeball.parent = root;
    const pupil = BABYLON.MeshBuilder.CreateSphere(`frP${i}`, { diameter: 0.1, segments: 5 }, scene);
    pupil.material = mat(scene, 0.05, 0.05, 0.05);
    pupil.position.set(x, y, z + 0.08);
    pupil.parent = root;
  });

  // Legs
  [[-0.4, 0, 0.2, true], [0.4, 0, 0.2, true], [-0.4, 0, -0.2, false], [0.4, 0, -0.2, false]].forEach(([lx, ly, lz, isFront], i) => {
    const leg = BABYLON.MeshBuilder.CreateBox(`frLeg${i}`, { width: isFront ? 0.4 : 0.35, height: 0.09, depth: 0.12 }, scene);
    leg.material = mat(scene, 0.22, 0.65, 0.24);
    leg.position.set(lx, ly + 0.04, lz);
    leg.parent = root;
  });

  const fsm = makeFSM(root, head, scene, trackT);
  return { type: 'frog', trackT, ...fsm };
}
