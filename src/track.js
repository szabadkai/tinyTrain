// track.js — Looping Catmull-Rom spline track with Path3D
// The track is the spine of everything: positions, tangents, arc-length distance.

import * as BABYLON from 'babylonjs';

const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);

// Hand-authored oval with a gentle bridge rise — roughly 50×35 world units
const RAW_CONTROL_POINTS = [
  V3(0,   0,  17),
  V3(7,   0,  20),
  V3(14,  0,  22),
  V3(21,  0,  20),
  V3(27,  0,  14),
  V3(30,  0,   7),
  V3(30,  0,   0),
  V3(28,  0,  -8),
  V3(22,  0, -14),
  // bridge section (rises to Y=2.2)
  V3(14,  2.2, -18),
  V3(7,   2.2, -20),
  V3(0,   2.2, -20),
  V3(-7,  2.2, -18),
  // back down
  V3(-14, 0, -14),
  V3(-22, 0,  -8),
  V3(-28, 0,   0),
  V3(-30, 0,   7),
  V3(-28, 0,  14),
  V3(-22, 0,  20),
  V3(-14, 0,  22),
  V3(-7,  0,  20),
];

let _path3d = null;
let _points = null;
let _tangents = null;
let _totalLength = 0;

export function createTrack(scene) {
  // Build closed Catmull-Rom spline — 24 interpolated points per segment
  const curve = BABYLON.Curve3.CreateCatmullRomSpline(RAW_CONTROL_POINTS, 24, true);
  const dense = curve.getPoints();

  _path3d      = new BABYLON.Path3D(dense);
  _points      = _path3d.getPoints();
  _tangents    = _path3d.getTangents();
  _totalLength = _path3d.length();   // .length() is a METHOD in Babylon 9.x

  _buildRails(scene, dense);
  _buildBridgeDeck(scene);

  return { path3d: _path3d, totalLength: _totalLength };
}

function _buildRails(scene, pts) {
  const railMat = new BABYLON.StandardMaterial('railMat', scene);
  railMat.diffuseColor  = new BABYLON.Color3(0.45, 0.28, 0.12);
  railMat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);

  const crossMat = new BABYLON.StandardMaterial('crossMat', scene);
  crossMat.diffuseColor  = new BABYLON.Color3(0.6, 0.38, 0.18);
  crossMat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);

  // Left & right rails offset perpendicular to tangent
  const leftPts  = [];
  const rightPts = [];
  const GAUGE = 0.55; // half-width between rails

  for (let i = 0; i < pts.length; i++) {
    const tan = _tangents[i] || BABYLON.Vector3.Forward();
    const side = BABYLON.Vector3.Cross(tan, BABYLON.Vector3.Up()).normalize();
    leftPts.push(pts[i].add(side.scale(-GAUGE)));
    rightPts.push(pts[i].add(side.scale( GAUGE)));
  }

  // Close the loop
  leftPts.push(leftPts[0].clone());
  rightPts.push(rightPts[0].clone());

  const lRail = BABYLON.MeshBuilder.CreateTube('lRail', { path: leftPts,  radius: 0.07, tessellation: 6, cap: BABYLON.Mesh.NO_CAP }, scene);
  const rRail = BABYLON.MeshBuilder.CreateTube('rRail', { path: rightPts, radius: 0.07, tessellation: 6, cap: BABYLON.Mesh.NO_CAP }, scene);
  lRail.material = rRail.material = railMat;

  // Cross-ties every ~10 points
  const tieMeshes = [];
  for (let i = 0; i < pts.length; i += 5) {
    const tie = BABYLON.MeshBuilder.CreateBox('tie', { width: GAUGE * 2.4, height: 0.08, depth: 0.18 }, scene);
    tie.position = pts[i].clone();
    // Rotate so width spans ACROSS the rails (use tangent, not side)
    const tan = _tangents[i] || BABYLON.Vector3.Forward();
    const angle = Math.atan2(tan.x, tan.z);
    tie.rotation.y = angle;
    tie.material = crossMat;
    tieMeshes.push(tie);
  }
}

function _buildBridgeDeck(scene) {
  const deckMat = new BABYLON.StandardMaterial('deckMat', scene);
  deckMat.diffuseColor = new BABYLON.Color3(0.72, 0.55, 0.30);

  // Approximate bridge span: control points 9–13 (the elevated section)
  // We just place a pair of simple archway pillars at those world positions
  const bridgePositions = [
    V3(7,  0, -20),
    V3(0,  0, -20),
    V3(-7, 0, -18),
  ];

  bridgePositions.forEach((pos, i) => {
    // Two pillars
    [-0.8, 0.8].forEach(dx => {
      const pillar = BABYLON.MeshBuilder.CreateCylinder(`bp${i}_${dx}`, { diameter: 0.35, height: 2.5, tessellation: 8 }, scene);
      pillar.position = new BABYLON.Vector3(pos.x + dx, 1.25, pos.z);
      pillar.material = deckMat;
    });
    // Top beam
    const beam = BABYLON.MeshBuilder.CreateBox(`bb${i}`, { width: 2.2, height: 0.22, depth: 0.25 }, scene);
    beam.position = new BABYLON.Vector3(pos.x, 2.5, pos.z);
    beam.material = deckMat;
  });
}

// ─── Public helpers ────────────────────────────────────────────────────────────

export function getTrackState(t) {
  if (!_points || !_tangents) return { position: BABYLON.Vector3.Zero(), tangent: BABYLON.Vector3.Forward() };
  const n   = _points.length;
  const idx = ((t % 1) + 1) % 1 * (n - 1);
  const i0  = Math.max(0, Math.min(Math.floor(idx), n - 1));
  const i1  = Math.max(0, Math.min(i0 + 1,          n - 1));
  const f   = idx - Math.floor(idx);

  const p0  = _points[i0]   ?? BABYLON.Vector3.Zero();
  const p1  = _points[i1]   ?? p0;
  const t0  = _tangents[i0] ?? BABYLON.Vector3.Forward();
  const t1  = _tangents[i1] ?? t0;

  const position = BABYLON.Vector3.Lerp(p0, p1, f);
  const rawTan   = BABYLON.Vector3.Lerp(t0, t1, f);
  const tangent  = rawTan.length() > 1e-6 ? rawTan.normalize() : BABYLON.Vector3.Forward();
  return { position, tangent };
}

export function advanceT(t, speedUnitsPerSec, deltaTime) {
  if (_totalLength === 0) return t;
  const delta = (speedUnitsPerSec * deltaTime) / _totalLength;
  return ((t + delta) % 1 + 1) % 1;
}

export function trackSpaceDistance(tA, tB) {
  // Normalized distance [0,0.5] accounting for loop wrap-around
  const d = Math.abs(tA - tB);
  return Math.min(d, 1 - d);
}

export function getPath3D() { return _path3d; }
export function getTotalLength() { return _totalLength; }
