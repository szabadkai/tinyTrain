// train.js — Train mesh assembly, movement along track, emotions, whistle

import * as BABYLON from 'babylonjs';
import { getTrackState, advanceT } from './track.js';
import { createSmokeSystem, createWhistlePuff, createSpeedLineSystem, createConfettiBurst, createSparkleBurst } from './particles.js';
import { playWhistle, playHorn, playWaveSound, initAudio } from './audio.js';
import * as Reactions from './reactions.js';

export const CRUISE_SPEED = 4.5;   // comfortable default speed (world units/sec)
export const MAX_SPEED    = 10;
export const MIN_SPEED    = -3;    // slight reverse

let scene_ref = null;

export function createTrain(scene, shadowGen) {
  scene_ref = scene;

  // ── Materials ──────────────────────────────────────────────────────────────
  const bodyMat  = _mat(scene, 'bodyMat',  0.18, 0.45, 0.85);  // bright blue
  const cabMat   = _mat(scene, 'cabMat',   0.95, 0.80, 0.20);  // warm yellow
  const chimMat  = _mat(scene, 'chimMat',  0.22, 0.22, 0.22);  // dark grey
  const wheelMat = _mat(scene, 'wheelMat', 0.20, 0.20, 0.20);
  const domeMat  = _mat(scene, 'domeMat',  0.85, 0.25, 0.25);  // red
  const eyeWhite = _mat(scene, 'eyeW',     1,    1,    1   );
  const eyePupil = _mat(scene, 'eyeP',     0.05, 0.05, 0.05);
  const smileMat = _mat(scene, 'smileM',   0.05, 0.05, 0.05);

  // ── Root node (everything parents to this) ─────────────────────────────────
  const root = new BABYLON.TransformNode('trainRoot', scene);

  // ── Body ───────────────────────────────────────────────────────────────────
  const body = BABYLON.MeshBuilder.CreateBox('body', { width: 1.3, height: 0.75, depth: 2.1 }, scene);
  body.material = bodyMat;
  body.position.y = 0.37;
  body.parent = root;

  // Front nose cap (cylinder gives a rounded snout)
  const nose = BABYLON.MeshBuilder.CreateCylinder('nose', { diameter: 0.75, height: 0.28, tessellation: 24 }, scene);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.37, 1.18);
  nose.material = bodyMat;
  nose.parent = root;

  // ── Cab ───────────────────────────────────────────────────────────────────
  const cab = BABYLON.MeshBuilder.CreateBox('cab', { width: 1.1, height: 0.6, depth: 0.85 }, scene);
  cab.material = cabMat;
  cab.position.set(0, 0.75 + 0.3, -0.6);
  cab.parent = root;

  // Cab roof
  const roof = BABYLON.MeshBuilder.CreateBox('roof', { width: 1.2, height: 0.12, depth: 0.95 }, scene);
  roof.material = chimMat;
  roof.position.set(0, 0.75 + 0.6 + 0.06, -0.6);
  roof.parent = root;

  // ── Chimney ───────────────────────────────────────────────────────────────
  const chimney = BABYLON.MeshBuilder.CreateCylinder('chimney', { diameterTop: 0.18, diameterBottom: 0.22, height: 0.5, tessellation: 16 }, scene);
  chimney.material = chimMat;
  chimney.position.set(0, 0.75 + 0.5 / 2, 0.75);
  chimney.parent = root;

  // Chimney tip node (smoke emits from here)
  const chimneyTip = new BABYLON.TransformNode('chimneyTip', scene);
  chimneyTip.position.set(0, 0.75 + 0.5 + 0.1, 0.75);
  chimneyTip.parent = root;

  // ── Boiler dome ───────────────────────────────────────────────────────────
  const dome = BABYLON.MeshBuilder.CreateSphere('dome', { diameter: 0.38, segments: 16 }, scene);
  dome.material = domeMat;
  dome.position.set(0, 0.75 + 0.19, 0.1);
  dome.parent = root;

  // ── Wheels (4) ─────────────────────────────────────────────────────────────
  const wheelPositions = [
    [-0.72,  0.22,  0.65],
    [ 0.72,  0.22,  0.65],
    [-0.72,  0.22, -0.55],
    [ 0.72,  0.22, -0.55],
  ];
  const wheels = wheelPositions.map((pos, i) => {
    const w = BABYLON.MeshBuilder.CreateCylinder(`wheel${i}`, { diameter: 0.44, height: 0.14, tessellation: 16 }, scene);
    w.rotation.z = Math.PI / 2;
    w.position.set(...pos);
    w.material = wheelMat;
    w.parent = root;
    return w;
  });

  // Wheel hub circles
  wheelPositions.forEach((pos, i) => {
    const hub = BABYLON.MeshBuilder.CreateCylinder(`hub${i}`, { diameter: 0.16, height: 0.15, tessellation: 12 }, scene);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(...pos);
    hub.material = bodyMat;
    hub.parent = root;
  });

  // ── Face (front of body) ──────────────────────────────────────────────────
  // Eye whites
  const eyeL = BABYLON.MeshBuilder.CreateSphere('eyeL', { diameter: 0.14, segments: 12 }, scene);
  const eyeR = BABYLON.MeshBuilder.CreateSphere('eyeR', { diameter: 0.14, segments: 12 }, scene);
  eyeL.material = eyeR.material = eyeWhite;
  eyeL.position.set(-0.22, 0.52, 1.06);
  eyeR.position.set( 0.22, 0.52, 1.06);
  eyeL.parent = eyeR.parent = root;

  // Eye pupils
  const pupL = BABYLON.MeshBuilder.CreateSphere('pupL', { diameter: 0.07, segments: 6 }, scene);
  const pupR = BABYLON.MeshBuilder.CreateSphere('pupR', { diameter: 0.07, segments: 6 }, scene);
  pupL.material = pupR.material = eyePupil;
  pupL.position.set(-0.22, 0.52, 1.12);
  pupR.position.set( 0.22, 0.52, 1.12);
  pupL.parent = pupR.parent = root;

  // Smile — a flattened torus arc
  const smile = BABYLON.MeshBuilder.CreateTorus('smile', { diameter: 0.32, thickness: 0.04, tessellation: 24 }, scene);
  smile.material = smileMat;
  smile.position.set(0, 0.35, 1.09);
  smile.rotation.x = Math.PI / 2;
  smile.scaling.y = 0.45; // squash into an arc
  smile.parent = root;

  // ── Headlight (SpotLight, starts disabled) ────────────────────────────────
  const headlight = new BABYLON.SpotLight('headlight',
    new BABYLON.Vector3(0, 0.45, 1.25),   // position on front of train
    new BABYLON.Vector3(0, -0.15, 1),      // direction: forward and slightly down
    Math.PI / 4,                            // angle cone
    4,                                      // exponent (falloff)
    scene
  );
  headlight.diffuse = new BABYLON.Color3(1, 0.95, 0.7);
  headlight.intensity = 1.8;
  headlight.range = 25;
  headlight.parent = root;
  headlight.setEnabled(false);
  let headlightOn = false;

  // ── Shadow casters ────────────────────────────────────────────────────────
  if (shadowGen) {
    [body, cab, roof, chimney].forEach(m => shadowGen.addShadowCaster(m));
  }

  // ── Smoke system ──────────────────────────────────────────────────────────
  const smokePs = createSmokeSystem(scene, chimneyTip);

  // ── Speed line system ─────────────────────────────────────────────────────
  const speedLinePs = createSpeedLineSystem(scene, root);

  // ── State ─────────────────────────────────────────────────────────────────
  let t = 0;
  let speed = CRUISE_SPEED;
  let targetSpeed = CRUISE_SPEED;
  let bobPhase = 0;
  let mood = 'happy'; // 'happy' | 'excited' | 'sleepy'
  let waveTimer = 0;  // countdown for wave animation

  // ── Controller object ─────────────────────────────────────────────────────
  const controller = {
    get position() { return root.position.clone(); },
    get t()        { return t; },
    get speed()    { return speed; },

    accelerate(delta) {
      targetSpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, targetSpeed + delta));
    },

    setTargetSpeed(s) {
      targetSpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, s));
    },

    coast(dt) {
      // Drift back toward cruise speed
      const diff = CRUISE_SPEED - targetSpeed;
      targetSpeed += diff * Math.min(1, dt * 1.2);
    },

    whistle() {
      initAudio();
      playWhistle();
      const tipWorld = chimneyTip.getAbsolutePosition();
      createWhistlePuff(scene, tipWorld);
      Reactions.emit('whistle', { trainT: t });
    },

    horn() {
      initAudio();
      playHorn();
      const tipWorld = chimneyTip.getAbsolutePosition();
      createConfettiBurst(scene, tipWorld);
      Reactions.emit('horn', { trainT: t });
    },

    toggleHeadlight() {
      headlightOn = !headlightOn;
      headlight.setEnabled(headlightOn);
    },

    wave() {
      initAudio();
      playWaveSound();
      waveTimer = 0.5; // seconds of wave animation
      createSparkleBurst(scene, root.position.add(new BABYLON.Vector3(0, 1.5, 0)));
    },

    update(dt) {
      // Smooth speed (faster lerp: 8 instead of 3 → ~125ms response)
      speed += (targetSpeed - speed) * Math.min(1, dt * 8);

      // Advance position
      t = advanceT(t, speed, dt);

      const { position, tangent } = getTrackState(t);

      // Bob / bounce
      bobPhase += dt * (2.5 + Math.abs(speed) * 0.3);
      const bob = Math.sin(bobPhase) * 0.03 * (Math.abs(speed) / CRUISE_SPEED);

      root.position.copyFrom(position);
      root.position.y += bob;

      // Align to track tangent
      const angle = Math.atan2(tangent.x, tangent.z);
      root.rotation.y = angle;

      // Slight pitch from track gradient
      root.rotation.x = -Math.atan2(tangent.y, Math.sqrt(tangent.x * tangent.x + tangent.z * tangent.z)) * 0.6;

      // Rotate wheels
      const wheelRot = (speed / 0.22) * dt * 0.5;
      wheels.forEach(w => { w.rotation.x += wheelRot; });

      // Smoke rate proportional to speed
      smokePs.emitRate = Math.max(2, Math.abs(speed) * 6);

      // Speed lines — only visible above speed 6
      const speedLineFactor = Math.max(0, (Math.abs(speed) - 6) / (MAX_SPEED - 6));
      speedLinePs.emitRate = speedLineFactor * 45;

      // Wave animation countdown
      if (waveTimer > 0) {
        waveTimer -= dt;
        // Bounce root up
        root.position.y += Math.sin(waveTimer * 20) * 0.08;
        // Big eyes during wave
        pupL.scaling.setAll(1.4);
        pupR.scaling.setAll(1.4);
        eyeL.scaling.setAll(1.2);
        eyeR.scaling.setAll(1.2);
      }

      // Emotion (lower thresholds for more responsiveness)
      if (waveTimer <= 0) {
        const spd = Math.abs(speed);
        if (spd < 1.5) {
          mood = 'sleepy';
          pupL.scaling.y = pupR.scaling.y = 0.4;
          eyeL.scaling.y = eyeR.scaling.y = 0.55;
          smile.scaling.y = 0.25;
        } else if (spd > 5.5) {
          mood = 'excited';
          pupL.scaling.setAll(1.3);
          pupR.scaling.setAll(1.3);
          eyeL.scaling.setAll(1.15);
          eyeR.scaling.setAll(1.15);
          smile.scaling.y = 0.6;
        } else {
          mood = 'happy';
          pupL.scaling.setAll(1);
          pupR.scaling.setAll(1);
          eyeL.scaling.setAll(1);
          eyeR.scaling.setAll(1);
          smile.scaling.y = 0.45;
        }
      }
    },
  };

  return controller;
}

// ── Material helper with fresnel rim glow ──────────────────────────────────────
function _mat(scene, name, r, g, b) {
  const m = new BABYLON.StandardMaterial(name, scene);
  m.diffuseColor  = new BABYLON.Color3(r, g, b);
  m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.12);
  m.specularPower = 48;

  // Soft fresnel rim — painted-toy edge glow
  m.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  m.emissiveFresnelParameters.bias  = 0.05;
  m.emissiveFresnelParameters.power = 2.5;
  m.emissiveFresnelParameters.leftColor  = new BABYLON.Color3(r * 0.3, g * 0.3, b * 0.3);
  m.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();

  return m;
}
