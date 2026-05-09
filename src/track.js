// track.js — Looping Catmull-Rom spline track with Path3D
// The track is the spine of everything: positions, tangents, arc-length distance.

import * as BABYLON from 'babylonjs';

const V3 = (x, y, z) => new BABYLON.Vector3(x, y, z);
export const RAIL_GAUGE = 0.55;
export const RAIL_VISUAL_Y = 0.12;
export const RAIL_RADIUS = 0.07;
const TIE_VISUAL_Y = 0.04;
const TIE_POINT_STEP = 10;
const BRIDGE_SUPPORT_POINT_STEP = 16;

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
let _arcLengths = null;
let _totalLength = 0;

export function createTrack(scene) {
  // Build closed Catmull-Rom spline. Extra samples keep arc-length motion smooth.
  const curve = BABYLON.Curve3.CreateCatmullRomSpline(RAW_CONTROL_POINTS, 48, true);
  const dense = curve.getPoints();

  _path3d      = new BABYLON.Path3D(dense);
  _points      = _path3d.getPoints();
  _tangents    = _path3d.getTangents();
  _arcLengths  = _buildArcLengthTable(_points);
  _totalLength = _arcLengths[_arcLengths.length - 1] || _path3d.length();

  _buildRails(scene, dense);
  _buildBridgeDeck(scene);

  return { path3d: _path3d, totalLength: _totalLength };
}

function _buildArcLengthTable(points) {
  const lengths = [0];
  let total = 0;

  for (let i = 1; i < points.length; i++) {
    total += BABYLON.Vector3.Distance(points[i - 1], points[i]);
    lengths.push(total);
  }

  return lengths;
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
  for (let i = 0; i < pts.length; i++) {
    const tan = _tangents[i] || BABYLON.Vector3.Forward();
    const side = BABYLON.Vector3.Cross(tan, BABYLON.Vector3.Up()).normalize();
    const railCenter = pts[i].add(new BABYLON.Vector3(0, RAIL_VISUAL_Y, 0));
    leftPts.push(railCenter.add(side.scale(-RAIL_GAUGE)));
    rightPts.push(railCenter.add(side.scale( RAIL_GAUGE)));
  }

  // Close the loop
  leftPts.push(leftPts[0].clone());
  rightPts.push(rightPts[0].clone());

  const lRail = BABYLON.MeshBuilder.CreateTube('lRail', { path: leftPts,  radius: RAIL_RADIUS, tessellation: 6, cap: BABYLON.Mesh.NO_CAP }, scene);
  const rRail = BABYLON.MeshBuilder.CreateTube('rRail', { path: rightPts, radius: RAIL_RADIUS, tessellation: 6, cap: BABYLON.Mesh.NO_CAP }, scene);
  lRail.material = rRail.material = railMat;

  // Cross-ties are decorative; keep them sparse even when the motion path is dense.
  const tieMeshes = [];
  for (let i = 0; i < pts.length; i += TIE_POINT_STEP) {
    const tie = BABYLON.MeshBuilder.CreateBox('tie', { width: RAIL_GAUGE * 2.4, height: 0.08, depth: 0.18 }, scene);
    tie.position = pts[i].add(new BABYLON.Vector3(0, TIE_VISUAL_Y, 0));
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
  deckMat.specularColor = new BABYLON.Color3(0.08, 0.06, 0.04);

  const elevated = [];
  for (let i = 0; i < _points.length; i += BRIDGE_SUPPORT_POINT_STEP) {
    if (_points[i].y > 0.75) elevated.push(i);
  }

  const leftStringer = [];
  const rightStringer = [];

  elevated.forEach((pointIndex, supportIndex) => {
    const pt = _points[pointIndex];
    const tan = _tangents[pointIndex] || BABYLON.Vector3.Forward();
    const side = BABYLON.Vector3.Cross(tan, BABYLON.Vector3.Up()).normalize();
    const angle = Math.atan2(tan.x, tan.z);
    const supportTopY = pt.y + TIE_VISUAL_Y - 0.12;
    const height = Math.max(0.2, supportTopY + 0.05);

    leftStringer.push(pt.add(side.scale(-RAIL_GAUGE)).add(new BABYLON.Vector3(0, TIE_VISUAL_Y - 0.12, 0)));
    rightStringer.push(pt.add(side.scale(RAIL_GAUGE)).add(new BABYLON.Vector3(0, TIE_VISUAL_Y - 0.12, 0)));

    [-1, 1].forEach((sideSign) => {
      const pillarPos = pt.add(side.scale(sideSign * RAIL_GAUGE * 1.45));
      const pillar = BABYLON.MeshBuilder.CreateCylinder(`bridgePillar${supportIndex}_${sideSign}`, {
        diameter: 0.22,
        height,
        tessellation: 8,
      }, scene);
      pillar.position.set(pillarPos.x, height / 2 - 0.02, pillarPos.z);
      pillar.material = deckMat;
    });

    const beam = BABYLON.MeshBuilder.CreateBox(`bridgeCrossBeam${supportIndex}`, {
      width: RAIL_GAUGE * 3.25,
      height: 0.16,
      depth: 0.24,
    }, scene);
    beam.position.set(pt.x, supportTopY, pt.z);
    beam.rotation.y = angle;
    beam.material = deckMat;
  });

  if (leftStringer.length > 1) {
    const left = BABYLON.MeshBuilder.CreateTube('bridgeLeftStringer', {
      path: leftStringer,
      radius: 0.06,
      tessellation: 6,
      cap: BABYLON.Mesh.NO_CAP,
    }, scene);
    const right = BABYLON.MeshBuilder.CreateTube('bridgeRightStringer', {
      path: rightStringer,
      radius: 0.06,
      tessellation: 6,
      cap: BABYLON.Mesh.NO_CAP,
    }, scene);
    left.material = right.material = deckMat;
  }
}

// ─── Public helpers ────────────────────────────────────────────────────────────

export function getTrackState(t) {
  if (!_points || !_tangents || !_arcLengths) {
    return { position: BABYLON.Vector3.Zero(), tangent: BABYLON.Vector3.Forward() };
  }

  const n = _points.length;
  if (n < 2 || _totalLength <= 0) {
    return { position: _points[0]?.clone() ?? BABYLON.Vector3.Zero(), tangent: BABYLON.Vector3.Forward() };
  }

  const targetDistance = ((t % 1) + 1) % 1 * _totalLength;
  let lo = 1;
  let hi = n - 1;

  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (_arcLengths[mid] < targetDistance) lo = mid + 1;
    else hi = mid;
  }

  const i1 = lo;
  const i0 = Math.max(0, i1 - 1);
  const segmentLength = _arcLengths[i1] - _arcLengths[i0];
  const f = segmentLength > 1e-6
    ? (targetDistance - _arcLengths[i0]) / segmentLength
    : 0;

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
