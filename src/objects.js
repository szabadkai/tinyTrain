// objects.js — 10 reactive world objects around the Sunny Meadows track
// Each object returns a ReactiveObject:
//   { trackT, enterRadius, leaveRadius, active, onApproach, onLeave, onWhistle }

import * as BABYLON from 'babylonjs';
import { createSparkleBurst, createConfettiBurst } from './particles.js';
import { playReactionSound } from './audio.js';

const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);

// ── Reusable helpers ──────────────────────────────────────────────────────────
function mat(scene, r, g, b, alpha) {
  const m = new BABYLON.StandardMaterial('om' + Math.random(), scene);
  m.diffuseColor  = new BABYLON.Color3(r, g, b);
  m.specularColor = new BABYLON.Color3(0.12, 0.12, 0.10);
  m.specularPower = 48;
  if (alpha !== undefined) m.alpha = alpha;

  // Fresnel rim glow
  m.emissiveFresnelParameters = new BABYLON.FresnelParameters();
  m.emissiveFresnelParameters.bias  = 0.04;
  m.emissiveFresnelParameters.power = 2.8;
  m.emissiveFresnelParameters.leftColor  = new BABYLON.Color3(r * 0.25, g * 0.25, b * 0.25);
  m.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();

  return m;
}

function animateProp(mesh, property, from, to, frames, scene, loop = false) {
  const anim = new BABYLON.Animation(
    'anim' + Math.random(), property, 60,
    BABYLON.Animation.ANIMATIONTYPE_FLOAT,
    loop ? BABYLON.Animation.ANIMATIONLOOPMODE_CYCLE : BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT
  );
  anim.setKeys([{ frame: 0, value: from }, { frame: frames, value: to }]);
  const ease = new BABYLON.SineEase();
  ease.setEasingMode(BABYLON.EasingFunction.EASINGMODE_EASEINOUT);
  anim.setEasingFunction(ease);
  mesh.animations = [anim];
  return scene.beginAnimation(mesh, 0, frames, loop);
}

function bounceAnim(mesh, scene, amount = 0.4, speed = 30) {
  // Quick up-then-down bounce
  const startY = mesh.position.y;
  animateProp(mesh, 'position.y', startY, startY + amount, speed / 2, scene).onAnimationEnd = () => {
    animateProp(mesh, 'position.y', startY + amount, startY, speed / 2, scene);
  };
}

function wobbleAnim(mesh, scene) {
  animateProp(mesh, 'rotation.z', -0.15, 0.15, 15, scene, false).onAnimationEnd = () => {
    animateProp(mesh, 'rotation.z', 0.15, 0, 12, scene);
  };
}

// ── Object factory ─────────────────────────────────────────────────────────────
export function createObjects(scene, _track, shadowGen) {
  const objects = [];

  objects.push(_makeOakTree       (scene, 0.05, shadowGen));
  objects.push(_makeFlowerPatch   (scene, 0.12));
  objects.push(_makeWindmill      (scene, 0.21, shadowGen));
  objects.push(_makePond          (scene, 0.30));
  objects.push(_makeCloud         (scene, 0.38));
  objects.push(_makeSunflower     (scene, 0.47));
  objects.push(_makeBarn          (scene, 0.55, shadowGen));
  objects.push(_makeRainbowArch   (scene, 0.63));
  objects.push(_makeBellTower     (scene, 0.72, shadowGen));
  objects.push(_makeMushrooms     (scene, 0.87));

  return objects;
}

// ── 1. Oak Tree ───────────────────────────────────────────────────────────────
function _makeOakTree(scene, trackT, shadowGen) {
  const root = new BABYLON.TransformNode('oakRoot', scene);
  root.position.set(-8, 0, 14);

  const trunk = BABYLON.MeshBuilder.CreateCylinder('oakTrunk', { diameterTop: 0.35, diameterBottom: 0.55, height: 2.5, tessellation: 16 }, scene);
  trunk.material = mat(scene, 0.45, 0.28, 0.12);
  trunk.position.y = 1.25;
  trunk.parent = root;

  const canopy = BABYLON.MeshBuilder.CreateSphere('oakCanopy', { diameter: 3.5, segments: 18 }, scene);
  canopy.material = mat(scene, 0.22, 0.62, 0.18);
  canopy.position.y = 3.5;
  canopy.parent = root;

  if (shadowGen) { shadowGen.addShadowCaster(trunk); shadowGen.addShadowCaster(canopy); }

  // Fruit (apples)
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    const apple = BABYLON.MeshBuilder.CreateSphere('apple', { diameter: 0.22, segments: 10 }, scene);
    apple.material = mat(scene, 0.9, 0.15, 0.15);
    apple.position.set(
      Math.cos(a) * 1.1, 3.2 + Math.random() * 0.8, Math.sin(a) * 1.1
    );
    apple.parent = root;
  }

  return {
    trackT, enterRadius: 10, leaveRadius: 12, active: false,
    onApproach() { wobbleAnim(canopy, scene); playReactionSound('object'); },
    onLeave()   {},
    onWhistle() {
      // Shake violently, drop "apples"
      animateProp(canopy, 'rotation.z', -0.3, 0.3, 8, scene, false).onAnimationEnd = () =>
        animateProp(canopy, 'rotation.z', 0.3, 0, 6, scene);
      createSparkleBurst(scene, root.position.add(V3(0, 3, 0)));
    },
  };
}

// ── 2. Flower Patch ───────────────────────────────────────────────────────────
function _makeFlowerPatch(scene, trackT) {
  const root = new BABYLON.TransformNode('flowerRoot', scene);
  root.position.set(18, 0, 10);

  const colors = [
    [1, 0.3, 0.5], [1, 0.8, 0.2], [0.6, 0.2, 1],
    [1, 0.5, 0.2], [0.3, 0.7, 1], [0.9, 0.9, 0.2],
  ];
  const heads = [];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const r = 0.6 + (i % 3) * 0.4;
    const stem = BABYLON.MeshBuilder.CreateCylinder(`ps${i}`, { diameter: 0.07, height: 0.55, tessellation: 6 }, scene);
    stem.material = mat(scene, 0.2, 0.6, 0.15);
    stem.position.set(Math.cos(angle) * r, 0.27, Math.sin(angle) * r);
    stem.parent = root;

    const head = BABYLON.MeshBuilder.CreateSphere(`ph${i}`, { diameter: 0.28, segments: 12 }, scene);
    const c = colors[i % colors.length];
    head.material = mat(scene, ...c);
    head.position.set(Math.cos(angle) * r, 0.62, Math.sin(angle) * r);
    head.parent = root;
    heads.push(head);
  }

  return {
    trackT, enterRadius: 8, leaveRadius: 10, active: false,
    onApproach() {
      heads.forEach((h, i) => setTimeout(() => bounceAnim(h, scene, 0.25), i * 60));
      playReactionSound('object');
    },
    onLeave() {},
    onWhistle() {
      heads.forEach((h, i) => {
        setTimeout(() => {
          animateProp(h, 'rotation.y', 0, Math.PI * 2, 30, scene);
          createSparkleBurst(scene, h.getAbsolutePosition());
        }, i * 80);
      });
    },
  };
}

// ── 3. Windmill ───────────────────────────────────────────────────────────────
function _makeWindmill(scene, trackT, shadowGen) {
  const root = new BABYLON.TransformNode('windmillRoot', scene);
  root.position.set(24, 0, -5);

  const body = BABYLON.MeshBuilder.CreateBox('wmBody', { width: 1.2, height: 3, depth: 1.2 }, scene);
  body.material = mat(scene, 0.92, 0.84, 0.62);
  body.position.y = 1.5;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body);

  const hub = BABYLON.MeshBuilder.CreateSphere('wmHub', { diameter: 0.3, segments: 12 }, scene);
  hub.material = mat(scene, 0.6, 0.2, 0.1);
  hub.position.set(0, 3.2, 0.65);
  hub.parent = root;

  const bladeRoot = new BABYLON.TransformNode('bladeRoot', scene);
  bladeRoot.position.set(0, 3.2, 0.7);
  bladeRoot.parent = root;

  for (let i = 0; i < 4; i++) {
    const blade = BABYLON.MeshBuilder.CreateBox(`wmBlade${i}`, { width: 0.18, height: 1.5, depth: 0.06 }, scene);
    blade.material = mat(scene, 0.8, 0.65, 0.35);
    blade.rotation.z = (i * Math.PI) / 2;
    blade.position.set(
      Math.sin((i * Math.PI) / 2) * 0.75,
      Math.cos((i * Math.PI) / 2) * 0.75,
      0
    );
    blade.parent = bladeRoot;
  }

  // Slow spin by default
  let spinSpeed = 0.4;
  let fast = false;
  scene.registerBeforeRender(() => {
    bladeRoot.rotation.z += spinSpeed * (scene.getEngine().getDeltaTime() / 1000);
  });

  return {
    trackT, enterRadius: 12, leaveRadius: 14, active: false,
    onApproach() { spinSpeed = 1.5; fast = true; playReactionSound('object'); },
    onLeave()   { spinSpeed = 0.4; fast = false; },
    onWhistle() {
      spinSpeed = 4;
      setTimeout(() => { spinSpeed = fast ? 1.5 : 0.4; }, 1200);
      createSparkleBurst(scene, bladeRoot.getAbsolutePosition());
    },
  };
}

// ── 4. Pond ───────────────────────────────────────────────────────────────────
function _makePond(scene, trackT) {
  const pos = V3(-5, 0.02, -16);

  const pond = BABYLON.MeshBuilder.CreateDisc('pond', { radius: 3.5, tessellation: 32 }, scene);
  pond.material = mat(scene, 0.25, 0.55, 0.90, 0.82);
  pond.rotation.x = Math.PI / 2;
  pond.position.copyFrom(pos);

  // Ripple rings
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = BABYLON.MeshBuilder.CreateTorus(`pondRing${i}`, { diameter: (i + 1) * 1.8, thickness: 0.06, tessellation: 24 }, scene);
    ring.material = mat(scene, 0.4, 0.7, 1, 0);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pos.x, 0.04, pos.z);
    ring.isPickable = false;
    rings.push(ring);
  }

  function _ripple() {
    rings.forEach((ring, i) => {
      setTimeout(() => {
        ring.material.alpha = 0.7;
        animateProp(ring, 'material.alpha', 0.7, 0, 40, scene);
        animateProp(ring, 'scaling.x', 0.5, 1.4, 40, scene);
        animateProp(ring, 'scaling.z', 0.5, 1.4, 40, scene);
      }, i * 200);
    });

    // Fish jump
    const fish = BABYLON.MeshBuilder.CreateSphere('fish', { diameter: 0.3, segments: 10 }, scene);
    const fm = mat(scene, 1, 0.7, 0.1);
    fish.material = fm;
    fish.position.copyFrom(pos);
    fish.position.y = 0.1;
    animateProp(fish, 'position.y', 0.1, 2.5, 18, scene, false).onAnimationEnd = () => {
      animateProp(fish, 'position.y', 2.5, 0.1, 18, scene, false).onAnimationEnd = () => {
        fish.dispose();
      };
    };
    playReactionSound('animal');
  }

  return {
    trackT, enterRadius: 10, leaveRadius: 12, active: false,
    onApproach() { _ripple(); },
    onLeave()   {},
    onWhistle() { _ripple(); _ripple(); },
  };
}

// ── 5. Cloud ──────────────────────────────────────────────────────────────────
function _makeCloud(scene, trackT) {
  const root = new BABYLON.TransformNode('cloudRoot', scene);
  root.position.set(-20, 8.5, 5);

  const puffs = [
    [0, 0, 0, 1.4], [-1.1, -0.3, 0, 1.1], [1.1, -0.3, 0, 1.0],
    [-0.5, 0.5, 0, 0.9], [0.6, 0.4, 0, 0.85],
  ];
  puffs.forEach(([x, y, z, d], i) => {
    const puff = BABYLON.MeshBuilder.CreateSphere(`cp${i}`, { diameter: d, segments: 14 }, scene);
    puff.material = mat(scene, 1, 1, 1);
    puff.position.set(x, y, z);
    puff.parent = root;
  });

  // Slow drift
  let phase = Math.random() * Math.PI * 2;
  const baseY = 8.5;
  scene.registerBeforeRender(() => {
    phase += scene.getEngine().getDeltaTime() / 4000;
    root.position.y = baseY + Math.sin(phase) * 0.3;
  });

  return {
    trackT, enterRadius: 12, leaveRadius: 14, active: false,
    onApproach() { playReactionSound('object'); },
    onLeave()   {},
    onWhistle() {
      // Rain candy sparkles downward
      for (let i = 0; i < 5; i++) {
        setTimeout(() => {
          const dropPos = root.position.add(V3(
            (Math.random() - 0.5) * 2, -1, (Math.random() - 0.5) * 2
          ));
          createConfettiBurst(scene, dropPos);
        }, i * 150);
      }
      playReactionSound('delight');
    },
  };
}

// ── 6. Giant Sunflower ────────────────────────────────────────────────────────
function _makeSunflower(scene, trackT) {
  const root = new BABYLON.TransformNode('sfRoot', scene);
  root.position.set(15, 0, -12);

  const stem = BABYLON.MeshBuilder.CreateCylinder('sfStem', { diameter: 0.2, height: 3.2, tessellation: 8 }, scene);
  stem.material = mat(scene, 0.2, 0.6, 0.15);
  stem.position.y = 1.6;
  stem.parent = root;

  const center = BABYLON.MeshBuilder.CreateDisc('sfCenter', { radius: 0.7, tessellation: 20 }, scene);
  center.material = mat(scene, 0.45, 0.25, 0.08);
  center.rotation.x = -Math.PI / 2;
  center.position.y = 3.25;
  center.parent = root;

  // Petals
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const petal = BABYLON.MeshBuilder.CreateBox(`sfP${i}`, { width: 0.3, height: 0.06, depth: 0.75 }, scene);
    petal.material = mat(scene, 1, 0.85, 0.1);
    petal.rotation.y = angle;
    petal.rotation.x = -Math.PI / 2;
    petal.position.set(Math.cos(angle) * 0.95, 3.25, Math.sin(angle) * 0.95);
    petal.parent = root;
  }

  return {
    trackT, enterRadius: 9, leaveRadius: 11, active: false,
    onApproach() {
      // Nod toward the train
      animateProp(stem, 'rotation.z', 0, 0.18, 20, scene, false).onAnimationEnd = () =>
        animateProp(stem, 'rotation.z', 0.18, 0, 20, scene);
      playReactionSound('object');
    },
    onLeave() {},
    onWhistle() {
      animateProp(center, 'rotation.z', 0, Math.PI * 2, 40, scene);
      createSparkleBurst(scene, root.position.add(V3(0, 3.5, 0)));
    },
  };
}

// ── 7. Red Barn ───────────────────────────────────────────────────────────────
function _makeBarn(scene, trackT, shadowGen) {
  const root = new BABYLON.TransformNode('barnRoot', scene);
  root.position.set(-18, 0, -8);

  const body = BABYLON.MeshBuilder.CreateBox('barnBody', { width: 3, height: 2.5, depth: 2.2 }, scene);
  body.material = mat(scene, 0.80, 0.18, 0.18);
  body.position.y = 1.25;
  body.parent = root;

  const roof = BABYLON.MeshBuilder.CreateBox('barnRoof', { width: 3.4, height: 0.1, depth: 2.5 }, scene);
  roof.material = mat(scene, 0.55, 0.12, 0.12);
  roof.position.y = 2.8;
  roof.scaling.y = 1;
  roof.parent = root;

  if (shadowGen) { shadowGen.addShadowCaster(body); shadowGen.addShadowCaster(roof); }

  // Triangular gable
  const gable = BABYLON.MeshBuilder.CreateCylinder('gable', { diameter: 3.4, height: 1.4, tessellation: 3 }, scene);
  gable.material = mat(scene, 0.55, 0.12, 0.12);
  gable.position.y = 3.35;
  gable.parent = root;

  // Door
  const door = BABYLON.MeshBuilder.CreateBox('barnDoor', { width: 0.7, height: 1.1, depth: 0.05 }, scene);
  door.material = mat(scene, 0.48, 0.28, 0.10);
  door.position.set(0, 0.55, 1.13);
  door.parent = root;

  return {
    trackT, enterRadius: 10, leaveRadius: 12, active: false,
    onApproach() { playReactionSound('object'); },
    onLeave()   {},
    onWhistle() {
      bounceAnim(root, scene, 0.3, 20);
      createConfettiBurst(scene, root.position.add(V3(0, 4, 0)));
    },
  };
}

// ── 8. Rainbow Arch ───────────────────────────────────────────────────────────
function _makeRainbowArch(scene, trackT) {
  const root = new BABYLON.TransformNode('rainbowRoot', scene);
  root.position.set(-14, 0, 18);

  const rainbowColors = [
    [1, 0.1, 0.1],
    [1, 0.6, 0],
    [1, 1, 0],
    [0.2, 0.85, 0.2],
    [0.2, 0.55, 1],
    [0.5, 0.1, 1],
    [0.9, 0.2, 0.9],
  ];

  const arches = rainbowColors.map((c, i) => {
    const arch = BABYLON.MeshBuilder.CreateTorus(`arch${i}`, {
      diameter: 4 + i * 0.7,
      thickness: 0.22,
      tessellation: 32
    }, scene);
    arch.material = mat(scene, ...c);
    arch.material.alpha = 0.0; // start hidden
    arch.rotation.x = Math.PI / 2;
    arch.position.y = 0.1;
    arch.parent = root;
    return arch;
  });

  function _activate() {
    arches.forEach((a, i) => {
      setTimeout(() => {
        a.material.alpha = 0.75;
        animateProp(a, 'scaling.y', 0.5, 1, 30, scene);
      }, i * 80);
    });
    setTimeout(() => {
      arches.forEach(a => { a.material.alpha = 0; });
    }, 3500);
    createConfettiBurst(scene, root.position.add(V3(0, 2, 0)));
    playReactionSound('delight');
  }

  return {
    trackT, enterRadius: 11, leaveRadius: 13, active: false,
    onApproach() { _activate(); },
    onLeave()   {},
    onWhistle() { _activate(); },
  };
}

// ── 9. Bell Tower ─────────────────────────────────────────────────────────────
function _makeBellTower(scene, trackT, shadowGen) {
  const root = new BABYLON.TransformNode('bellRoot', scene);
  root.position.set(8, 0, -22);

  const tower = BABYLON.MeshBuilder.CreateCylinder('bellTower', { diameterTop: 0.8, diameterBottom: 1.1, height: 4, tessellation: 16 }, scene);
  tower.material = mat(scene, 0.88, 0.84, 0.68);
  tower.position.y = 2;
  tower.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(tower);

  const cap = BABYLON.MeshBuilder.CreateCylinder('bellCap', { diameterTop: 0.1, diameterBottom: 1.0, height: 1.0, tessellation: 16 }, scene);
  cap.material = mat(scene, 0.70, 0.55, 0.22);
  cap.position.y = 4.5;
  cap.parent = root;

  const bell = BABYLON.MeshBuilder.CreateSphere('bell', { diameter: 0.55, segments: 16 }, scene);
  bell.material = mat(scene, 0.85, 0.72, 0.18);
  bell.position.y = 3.9;
  bell.parent = root;

  function _ringBell() {
    animateProp(bell, 'rotation.z', -0.4, 0.4, 8, scene, false).onAnimationEnd = () => {
      animateProp(bell, 'rotation.z', 0.4, -0.3, 8, scene, false).onAnimationEnd = () => {
        animateProp(bell, 'rotation.z', -0.3, 0, 6, scene);
      };
    };
    playReactionSound('object');
    createSparkleBurst(scene, bell.getAbsolutePosition());
  }

  return {
    trackT, enterRadius: 10, leaveRadius: 12, active: false,
    onApproach() { _ringBell(); },
    onLeave()   {},
    onWhistle() { _ringBell(); },
  };
}

// ── 10. Mushroom Cluster ──────────────────────────────────────────────────────
function _makeMushrooms(scene, trackT) {
  const root = new BABYLON.TransformNode('mushRoot', scene);
  root.position.set(-25, 0, -18);

  const caps = [];
  const config = [
    [0, 0, 0.65, [1, 0.2, 0.15]],
    [-0.8, 0, 0.45, [1, 0.75, 0.1]],
    [0.75, 0, 0.4,  [0.4, 0.6, 1]],
    [-0.3, 0, 0.35, [0.9, 0.3, 0.9]],
    [0.3,  0, 0.55, [0.2, 0.8, 0.3]],
  ];
  config.forEach(([x, _y, r, c], i) => {
    const stem = BABYLON.MeshBuilder.CreateCylinder(`ms${i}`, { diameter: r * 0.5, height: r * 1.5, tessellation: 8 }, scene);
    stem.material = mat(scene, 0.95, 0.90, 0.80);
    stem.position.set(x, r * 0.75, 0);
    stem.parent = root;

    const cap = BABYLON.MeshBuilder.CreateSphere(`mc${i}`, { diameter: r * 1.8, segments: 14 }, scene);
    cap.material = mat(scene, ...c);
    cap.scaling.y = 0.65;
    cap.position.set(x, r * 1.5 + r * 0.55, 0);
    cap.parent = root;
    caps.push(cap);

    // Polka dots on cap
    for (let d = 0; d < 3; d++) {
      const ang = (d / 3) * Math.PI * 2 + i;
      const dot = BABYLON.MeshBuilder.CreateSphere(`md${i}${d}`, { diameter: r * 0.22, segments: 5 }, scene);
      dot.material = mat(scene, 1, 1, 1);
      dot.position.set(x + Math.cos(ang) * r * 0.55, r * 1.5 + r * 0.7, Math.sin(ang) * r * 0.4);
      dot.parent = root;
    }
  });

  return {
    trackT, enterRadius: 9, leaveRadius: 11, active: false,
    onApproach() {
      caps.forEach((c, i) => setTimeout(() => bounceAnim(c, scene, 0.3), i * 80));
      playReactionSound('object');
    },
    onLeave() {},
    onWhistle() {
      caps.forEach((c, i) => {
        setTimeout(() => {
          bounceAnim(c, scene, 0.5);
          createSparkleBurst(scene, c.getAbsolutePosition());
        }, i * 100);
      });
    },
  };
}
