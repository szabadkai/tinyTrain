// particles.js — All particle systems. Textures are generated via DynamicTexture.

import * as BABYLON from 'babylonjs';

function makeSoftCircleTexture(scene, name, r, g, b) {
  const tex = new BABYLON.DynamicTexture(name, { width: 64, height: 64 }, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0,   `rgba(${r},${g},${b},1)`);
  grad.addColorStop(0.6, `rgba(${r},${g},${b},0.6)`);
  grad.addColorStop(1,   `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  tex.update();
  return tex;
}

function makeRectTexture(scene, name) {
  const tex = new BABYLON.DynamicTexture(name, { width: 16, height: 32 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 16, 32);
  tex.update();
  return tex;
}

// ─── Smoke (persistent, speed-driven) ─────────────────────────────────────────
export function createSmokeSystem(scene, emitterMesh) {
  const ps = new BABYLON.ParticleSystem('smoke', 120, scene);
  ps.particleTexture = makeSoftCircleTexture(scene, 'smokeTex', 220, 220, 220);
  ps.emitter = emitterMesh;
  ps.minEmitBox = new BABYLON.Vector3(-0.05, 0, -0.05);
  ps.maxEmitBox = new BABYLON.Vector3( 0.05, 0,  0.05);

  ps.direction1 = new BABYLON.Vector3(-0.3, 1.0, -0.3);
  ps.direction2 = new BABYLON.Vector3( 0.3, 1.8,  0.3);

  ps.minLifeTime = 1.2;
  ps.maxLifeTime = 2.8;
  ps.minSize     = 0.15;
  ps.maxSize     = 0.55;
  ps.minEmitPower = 0.4;
  ps.maxEmitPower = 1.2;
  ps.updateSpeed  = 0.02;
  ps.emitRate = 8;

  ps.color1 = new BABYLON.Color4(0.92, 0.92, 0.92, 0.9);
  ps.color2 = new BABYLON.Color4(0.70, 0.70, 0.70, 0.5);
  ps.colorDead = new BABYLON.Color4(0.5, 0.5, 0.5, 0);

  ps.gravity = new BABYLON.Vector3(0, 0.5, 0);
  ps.start();
  return ps;
}

// ─── Confetti burst (one-shot on delight) ─────────────────────────────────────
export function createConfettiBurst(scene, position) {
  const ps = new BABYLON.ParticleSystem('confetti', 100, scene);
  ps.particleTexture = makeRectTexture(scene, 'confTex');
  ps.emitter = position.clone();

  ps.direction1 = new BABYLON.Vector3(-4, 6, -4);
  ps.direction2 = new BABYLON.Vector3( 4, 10, 4);

  ps.minLifeTime = 1.2;
  ps.maxLifeTime = 2.5;
  ps.minSize     = 0.15;
  ps.maxSize     = 0.35;
  ps.minEmitPower = 3;
  ps.maxEmitPower = 7;
  ps.emitRate = 200;
  ps.updateSpeed = 0.02;
  ps.minAngularSpeed = 2;
  ps.maxAngularSpeed = 8;
  ps.gravity = new BABYLON.Vector3(0, -5, 0);

  // Colourful confetti
  const colors = [
    [1, 0.3, 0.3], [1, 0.9, 0.2], [0.3, 0.8, 0.3],
    [0.3, 0.6, 1], [0.9, 0.3, 0.9], [1, 0.6, 0.2],
  ];
  const pick = colors[Math.floor(Math.random() * colors.length)];
  ps.color1    = new BABYLON.Color4(...pick, 1);
  ps.color2    = new BABYLON.Color4(...colors[(colors.indexOf(pick) + 1) % colors.length], 1);
  ps.colorDead = new BABYLON.Color4(1, 1, 1, 0);

  ps.targetStopDuration = 0.2;
  ps.disposeOnStop = true;
  ps.start();
}

// ─── Sparkle burst (animal reaction) ──────────────────────────────────────────
export function createSparkleBurst(scene, position) {
  const ps = new BABYLON.ParticleSystem('sparkle', 50, scene);
  ps.particleTexture = makeSoftCircleTexture(scene, 'sparkTex', 255, 240, 120);
  ps.emitter = position.clone();

  ps.direction1 = new BABYLON.Vector3(-3, 3, -3);
  ps.direction2 = new BABYLON.Vector3( 3, 6,  3);

  ps.minLifeTime  = 0.4;
  ps.maxLifeTime  = 0.9;
  ps.minSize      = 0.08;
  ps.maxSize      = 0.22;
  ps.minEmitPower = 2;
  ps.maxEmitPower = 5;
  ps.emitRate = 300;

  ps.color1    = new BABYLON.Color4(1, 0.95, 0.4, 1);
  ps.color2    = new BABYLON.Color4(1, 0.7,  0.2, 1);
  ps.colorDead = new BABYLON.Color4(1, 1,    1,   0);

  ps.addSizeGradient(0,   0.2);
  ps.addSizeGradient(0.5, 0.18);
  ps.addSizeGradient(1,   0);

  ps.targetStopDuration = 0.12;
  ps.disposeOnStop = true;
  ps.start();
}

// ─── Rain system (weather toggle) ─────────────────────────────────────────────
export function createRainSystem(scene) {
  const tex = new BABYLON.DynamicTexture('rainTex', { width: 8, height: 32 }, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, 'rgba(180,220,255,0)');
  grad.addColorStop(0.4, 'rgba(180,220,255,0.9)');
  grad.addColorStop(1, 'rgba(180,220,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 32);
  tex.update();

  const ps = new BABYLON.ParticleSystem('rain', 400, scene);
  ps.particleTexture = tex;

  const emitter = new BABYLON.AbstractMesh('rainEmitter', scene);
  emitter.position = new BABYLON.Vector3(0, 18, 0);
  ps.emitter = emitter;

  ps.createBoxEmitter(
    new BABYLON.Vector3(-1, -1, -1),
    new BABYLON.Vector3( 1, -1,  1),
    new BABYLON.Vector3(-30, 0, -30),
    new BABYLON.Vector3( 30, 0,  30)
  );

  ps.direction1 = new BABYLON.Vector3(-0.5, -10, -0.5);
  ps.direction2 = new BABYLON.Vector3( 0.5, -14,  0.5);

  ps.minLifeTime  = 1.2;
  ps.maxLifeTime  = 2;
  ps.minSize      = 0.04;
  ps.maxSize      = 0.09;
  ps.minEmitPower = 8;
  ps.maxEmitPower = 12;
  ps.emitRate     = 300;
  ps.updateSpeed  = 0.03;

  ps.color1    = new BABYLON.Color4(0.7, 0.85, 1, 0.8);
  ps.color2    = new BABYLON.Color4(0.6, 0.8,  1, 0.5);
  ps.colorDead = new BABYLON.Color4(0.6, 0.8,  1, 0);

  ps.gravity = new BABYLON.Vector3(0, -9, 0);
  // Don't start yet — controlled by world.js weather toggle
  return { ps, emitter };
}

// ─── Speed lines (persistent, speed-driven streaks) ───────────────────────────
export function createSpeedLineSystem(scene, emitterNode) {
  const tex = makeRectTexture(scene, 'speedLineTex');

  const ps = new BABYLON.ParticleSystem('speedLines', 60, scene);
  ps.particleTexture = tex;
  ps.emitter = emitterNode;

  // Emit from a wide box around the train
  ps.minEmitBox = new BABYLON.Vector3(-4, 0.5, -2);
  ps.maxEmitBox = new BABYLON.Vector3( 4, 3,    2);

  // Streaks fly backward
  ps.direction1 = new BABYLON.Vector3(-1, 0, -8);
  ps.direction2 = new BABYLON.Vector3( 1, 0.5, -12);

  ps.minLifeTime  = 0.15;
  ps.maxLifeTime  = 0.35;
  ps.minSize      = 0.02;
  ps.maxSize      = 0.06;
  ps.minEmitPower = 6;
  ps.maxEmitPower = 10;
  ps.emitRate     = 0;    // controlled externally based on speed
  ps.updateSpeed  = 0.02;

  ps.color1    = new BABYLON.Color4(1, 1, 1, 0.4);
  ps.color2    = new BABYLON.Color4(0.8, 0.9, 1, 0.25);
  ps.colorDead = new BABYLON.Color4(1, 1, 1, 0);

  ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;

  ps.start();
  return ps;
}

// ─── Whistle puff (one-shot from chimney tip) ─────────────────────────────────
export function createWhistlePuff(scene, position) {
  const ps = new BABYLON.ParticleSystem('wpuff', 30, scene);
  ps.particleTexture = makeSoftCircleTexture(scene, 'wpuffTex', 255, 255, 255);
  ps.emitter = position.clone();

  ps.direction1 = new BABYLON.Vector3(-1, 2, -1);
  ps.direction2 = new BABYLON.Vector3( 1, 3,  1);

  ps.minLifeTime  = 0.5;
  ps.maxLifeTime  = 1;
  ps.minSize      = 0.1;
  ps.maxSize      = 0.4;
  ps.minEmitPower = 1.5;
  ps.maxEmitPower = 3;
  ps.emitRate = 150;

  ps.color1    = new BABYLON.Color4(1, 1, 1, 0.95);
  ps.colorDead = new BABYLON.Color4(1, 1, 1, 0);

  ps.targetStopDuration = 0.1;
  ps.disposeOnStop = true;
  ps.start();
}
