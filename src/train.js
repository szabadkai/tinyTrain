// train.js — Train mesh assembly, movement along track, emotions, whistle

import * as BABYLON from "babylonjs";
import {
    RAIL_GAUGE,
    RAIL_RADIUS,
    RAIL_VISUAL_Y,
    getTrackState,
    advanceT,
} from "./track.js";
import {
    createSpeedLineSystem,
    createConfettiBurst,
    createSparkleBurst,
} from "./particles.js";
import {
    playWhistle,
    playHorn,
    playWaveSound,
    initAudio,
    update as updateAudio,
} from "./audio.js";
import { getCurrentChordTones, snapToChord } from "./harmony.js";
import * as Reactions from "./reactions.js";

export const CRUISE_SPEED = 4.5; // comfortable default speed (world units/sec)
export const MAX_SPEED = 10;
export const MIN_SPEED = -3; // slight reverse

let scene_ref = null;
const RAIL_TOP_Y = RAIL_VISUAL_Y + RAIL_RADIUS;
const SMALL_WHEEL_RADIUS = 0.21;
const DRIVER_WHEEL_RADIUS = 0.32;
const WHEEL_CONTACT_Y = RAIL_TOP_Y + SMALL_WHEEL_RADIUS;
const CHASSIS_Y = WHEEL_CONTACT_Y + 0.08;
const FOOTPLATE_HEIGHT = 0.12;
const FOOTPLATE_TOP_Y = CHASSIS_Y + FOOTPLATE_HEIGHT / 2;
const BOILER_DIAMETER = 0.82;
const BOILER_Y = FOOTPLATE_TOP_Y + BOILER_DIAMETER / 2 - 0.02;
const BOILER_LENGTH = 2.7;
const BOILER_Z = 0.34;
const CAB_HEIGHT = 1.02;
const CAB_Y = FOOTPLATE_TOP_Y + CAB_HEIGHT / 2 - 0.02;
const CAB_Z = -1.18;

export function createTrain(scene, shadowGen) {
    scene_ref = scene;

    // ── Materials ──────────────────────────────────────────────────────────────
    const bodyMat = _mat(scene, "bodyMat", 0.1, 0.66, 0.74); // storybook teal
    const cabMat = _mat(scene, "cabMat", 0.96, 0.38, 0.32); // warm coral
    const chimMat = _mat(scene, "chimMat", 0.16, 0.22, 0.25); // charcoal blue
    const wheelMat = _mat(scene, "wheelMat", 0.22, 0.16, 0.28);
    const domeMat = _mat(scene, "domeMat", 0.98, 0.82, 0.24); // sunny yellow
    const trimMat = _mat(scene, "trimMat", 0.98, 0.55, 0.18);
    const brassMat = _mat(scene, "brassMat", 0.98, 0.74, 0.2);
    const windowMat = _mat(scene, "windowMat", 0.55, 0.82, 0.95);
    const faceMat = _mat(scene, "faceMat", 0.98, 0.91, 0.74);
    const cheekMat = _mat(scene, "cheekMat", 1.0, 0.5, 0.55);
    const roofMat = _mat(scene, "roofMat", 0.18, 0.5, 0.34);
    const eyeWhite = _mat(scene, "eyeW", 1, 1, 1);
    const eyePupil = _mat(scene, "eyeP", 0.05, 0.05, 0.05);
    const smileMat = _mat(scene, "smileM", 0.05, 0.05, 0.05);

    // ── Root node (everything parents to this) ─────────────────────────────────
    const root = new BABYLON.TransformNode("trainRoot", scene);

    // ── Body ───────────────────────────────────────────────────────────────────
    const body = BABYLON.MeshBuilder.CreateCylinder(
        "body",
        { diameter: BOILER_DIAMETER, height: BOILER_LENGTH, tessellation: 28 },
        scene,
    );
    body.material = bodyMat;
    body.rotation.x = Math.PI / 2;
    body.scaling.x = 1.25;
    body.position.y = BOILER_Y;
    body.position.z = BOILER_Z;
    body.parent = root;

    const belly = BABYLON.MeshBuilder.CreateBox(
        "roundedBelly",
        { width: 1.1, height: 0.18, depth: BOILER_LENGTH - 0.18 },
        scene,
    );
    belly.material = bodyMat;
    belly.position.set(0, FOOTPLATE_TOP_Y + 0.08, BOILER_Z);
    belly.parent = root;

    const footplate = BABYLON.MeshBuilder.CreateBox(
        "footplate",
        { width: 0.96, height: FOOTPLATE_HEIGHT, depth: 3.55 },
        scene,
    );
    footplate.material = chimMat;
    footplate.position.set(0, CHASSIS_Y, 0.18);
    footplate.parent = root;

    [-0.72, 0.18, 1.08].forEach((z, i) => {
        const band = BABYLON.MeshBuilder.CreateTorus(
            `boilerBand${i}`,
            { diameter: BOILER_DIAMETER + 0.06, thickness: 0.045, tessellation: 28 },
            scene,
        );
        band.material = trimMat;
        band.rotation.x = Math.PI / 2;
        band.position.set(0, BOILER_Y, z);
        band.scaling.x = 1.25;
        band.parent = root;
    });

    // Rounded face plate inspired by preschool toy trains, without copying any one character.
    const nose = BABYLON.MeshBuilder.CreateCylinder(
        "nose",
        { diameter: BOILER_DIAMETER, height: 0.24, tessellation: 28 },
        scene,
    );
    nose.rotation.x = Math.PI / 2;
    nose.scaling.x = 1.25;
    nose.position.set(0, BOILER_Y, 1.82);
    nose.material = bodyMat;
    nose.parent = root;

    const smokeboxDoor = BABYLON.MeshBuilder.CreateCylinder(
        "smokeboxDoor",
        { diameter: 0.52, height: 0.055, tessellation: 28 },
        scene,
    );
    smokeboxDoor.rotation.x = Math.PI / 2;
    smokeboxDoor.scaling.x = 1.1;
    smokeboxDoor.position.set(0, BOILER_Y, 1.99);
    smokeboxDoor.material = faceMat;
    smokeboxDoor.parent = root;

    const headlampShell = BABYLON.MeshBuilder.CreateCylinder(
        "headlampShell",
        { diameter: 0.2, height: 0.16, tessellation: 16 },
        scene,
    );
    headlampShell.rotation.x = Math.PI / 2;
    headlampShell.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.1, 1.78);
    headlampShell.material = brassMat;
    headlampShell.parent = root;

    const lampGlass = BABYLON.MeshBuilder.CreateCylinder(
        "lampGlass",
        { diameter: 0.15, height: 0.035, tessellation: 16 },
        scene,
    );
    lampGlass.rotation.x = Math.PI / 2;
    lampGlass.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.1, 1.88);
    lampGlass.material = _mat(scene, "lampGlassMat", 1, 0.95, 0.55);
    lampGlass.parent = root;

    // ── Cab ───────────────────────────────────────────────────────────────────
    const cab = BABYLON.MeshBuilder.CreateBox(
        "cab",
        { width: 1.02, height: CAB_HEIGHT, depth: 0.74 },
        scene,
    );
    cab.material = cabMat;
    cab.position.set(0, CAB_Y, CAB_Z);
    cab.parent = root;

    [-0.525, 0.525].forEach((x, i) => {
        const sideWindow = BABYLON.MeshBuilder.CreateBox(
            `cabSideWindow${i}`,
            { width: 0.04, height: 0.32, depth: 0.3 },
            scene,
        );
        sideWindow.material = windowMat;
        sideWindow.position.set(x, CAB_Y + 0.17, CAB_Z + 0.04);
        sideWindow.parent = root;
    });

    const cabFrontWindow = BABYLON.MeshBuilder.CreateBox(
        "cabFrontWindow",
        { width: 0.44, height: 0.3, depth: 0.04 },
        scene,
    );
    cabFrontWindow.material = windowMat;
    cabFrontWindow.position.set(0, CAB_Y + 0.17, CAB_Z + 0.39);
    cabFrontWindow.parent = root;

    const rearWindow = BABYLON.MeshBuilder.CreateBox(
        "cabRearWindow",
        { width: 0.44, height: 0.3, depth: 0.04 },
        scene,
    );
    rearWindow.material = windowMat;
    rearWindow.position.set(0, CAB_Y + 0.17, CAB_Z - 0.39);
    rearWindow.parent = root;

    const cabBaseTrim = BABYLON.MeshBuilder.CreateBox(
        "cabBaseTrim",
        { width: 0.96, height: 0.08, depth: 0.84 },
        scene,
    );
    cabBaseTrim.material = trimMat;
    cabBaseTrim.position.set(0, FOOTPLATE_TOP_Y + 0.08, CAB_Z);
    cabBaseTrim.parent = root;

    // A simple square cab reads better at toddler-game scale than the previous arched roof.
    const roof = BABYLON.MeshBuilder.CreateBox(
        "roof",
        { width: 1.2, height: 0.14, depth: 0.92 },
        scene,
    );
    roof.material = roofMat;
    roof.position.set(0, CAB_Y + CAB_HEIGHT / 2 + 0.08, CAB_Z);
    roof.parent = root;

    // ── Chimney ───────────────────────────────────────────────────────────────
    const chimney = BABYLON.MeshBuilder.CreateCylinder(
        "chimney",
        {
            diameterTop: 0.18,
            diameterBottom: 0.22,
            height: 0.62,
            tessellation: 16,
        },
        scene,
    );
    chimney.material = roofMat;
    chimney.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.23, 1.32);
    chimney.parent = root;

    const chimneyLip = BABYLON.MeshBuilder.CreateTorus(
        "chimneyLip",
        { diameter: 0.26, thickness: 0.04, tessellation: 18 },
        scene,
    );
    chimneyLip.material = roofMat;
    chimneyLip.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.55, 1.32);
    chimneyLip.parent = root;

    // Chimney tip node for horn/whistle reactions.
    const chimneyTip = new BABYLON.TransformNode("chimneyTip", scene);
    chimneyTip.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.66, 1.32);
    chimneyTip.parent = root;

    // ── Boiler dome ───────────────────────────────────────────────────────────
    const dome = BABYLON.MeshBuilder.CreateSphere(
        "dome",
        { diameter: 0.38, segments: 16 },
        scene,
    );
    dome.material = domeMat;
    dome.scaling.y = 0.75;
    dome.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.04, 0.42);
    dome.parent = root;

    const bell = BABYLON.MeshBuilder.CreateCylinder(
        "bell",
        {
            diameterTop: 0.24,
            diameterBottom: 0.34,
            height: 0.24,
            tessellation: 16,
        },
        scene,
    );
    bell.material = brassMat;
    bell.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.12, 0.9);
    bell.parent = root;

    const bellHandle = BABYLON.MeshBuilder.CreateTorus(
        "bellHandle",
        { diameter: 0.16, thickness: 0.025, tessellation: 12 },
        scene,
    );
    bellHandle.material = brassMat;
    bellHandle.rotation.x = Math.PI / 2;
    bellHandle.position.set(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.27, 0.9);
    bellHandle.parent = root;

    // ── Wheels (three pairs: big rear driver, two smaller front pairs) ─────────
    const wheelX = RAIL_GAUGE;
    const wheelAxles = [
        { z: -0.86, radius: DRIVER_WHEEL_RADIUS },
        { z: 0.28, radius: SMALL_WHEEL_RADIUS },
        { z: 1.24, radius: SMALL_WHEEL_RADIUS },
    ];
    const wheelSpecs = wheelAxles.flatMap(({ z, radius }) => [
        { x: -wheelX, y: RAIL_TOP_Y + radius, z, radius },
        { x: wheelX, y: RAIL_TOP_Y + radius, z, radius },
    ]);
    const wheels = wheelSpecs.map((spec, i) => {
        const w = BABYLON.MeshBuilder.CreateCylinder(
            `wheel${i}`,
            { diameter: spec.radius * 2, height: 0.16, tessellation: 24 },
            scene,
        );
        w.rotation.z = Math.PI / 2;
        w.position.set(spec.x, spec.y, spec.z);
        w.material = wheelMat;
        w.parent = root;
        w.metadata = { radius: spec.radius };
        return w;
    });

    // Wheel hub circles
    wheelSpecs.forEach((spec, i) => {
        const hub = BABYLON.MeshBuilder.CreateCylinder(
            `hub${i}`,
            { diameter: spec.radius * 0.52, height: 0.18, tessellation: 16 },
            scene,
        );
        hub.position.set(0, 0, 0);
        hub.material = trimMat;
        hub.parent = wheels[i];
    });

    wheelSpecs.forEach((spec, i) => {
        for (let spokeIndex = 0; spokeIndex < 4; spokeIndex++) {
            const spoke = BABYLON.MeshBuilder.CreateBox(
                `wheelSpoke${i}_${spokeIndex}`,
                { width: 0.03, height: 0.03, depth: spec.radius * 1.35 },
                scene,
            );
            spoke.material = trimMat;
            spoke.rotation.x = (spokeIndex * Math.PI) / 4;
            spoke.rotation.z = Math.PI / 2;
            spoke.parent = wheels[i];
            spoke.position.set(0, 0, 0);
        }
    });

    const sideRods = [-wheelX, wheelX].map((x, i) => {
        const rod = BABYLON.MeshBuilder.CreateBox(
            `sideRod${i}`,
            { width: 0.055, height: 0.045, depth: 2.2 },
            scene,
        );
        rod.material = brassMat;
        rod.position.set(x, RAIL_TOP_Y + 0.26, 0.2);
        rod.parent = root;
        return rod;
    });

    [-0.3, 0.3].forEach((x, i) => {
        const buffer = BABYLON.MeshBuilder.CreateCylinder(
            `frontBuffer${i}`,
            { diameter: 0.16, height: 0.14, tessellation: 14 },
            scene,
        );
        buffer.material = chimMat;
        buffer.rotation.x = Math.PI / 2;
        buffer.position.set(x, CHASSIS_Y + 0.06, 2.04);
        buffer.parent = root;
    });

    const coupler = BABYLON.MeshBuilder.CreateTorus(
        "frontCoupler",
        { diameter: 0.24, thickness: 0.035, tessellation: 16 },
        scene,
    );
    coupler.material = chimMat;
    coupler.rotation.x = Math.PI / 2;
    coupler.position.set(0, CHASSIS_Y, 2.16);
    coupler.parent = root;

    // ── Face (front of body) ──────────────────────────────────────────────────
    // Eye whites
    const eyeL = BABYLON.MeshBuilder.CreateSphere(
        "eyeL",
        { diameter: 0.18, segments: 14 },
        scene,
    );
    const eyeR = BABYLON.MeshBuilder.CreateSphere(
        "eyeR",
        { diameter: 0.18, segments: 14 },
        scene,
    );
    eyeL.material = eyeR.material = eyeWhite;
    eyeL.scaling.x = eyeR.scaling.x = 1.18;
    eyeL.position.set(-0.2, BOILER_Y + 0.07, 2.03);
    eyeR.position.set(0.2, BOILER_Y + 0.07, 2.03);
    eyeL.parent = eyeR.parent = root;

    // Eye pupils
    const pupL = BABYLON.MeshBuilder.CreateSphere(
        "pupL",
        { diameter: 0.08, segments: 8 },
        scene,
    );
    const pupR = BABYLON.MeshBuilder.CreateSphere(
        "pupR",
        { diameter: 0.08, segments: 8 },
        scene,
    );
    pupL.material = pupR.material = eyePupil;
    pupL.position.set(-0.18, BOILER_Y + 0.05, 2.12);
    pupR.position.set(0.22, BOILER_Y + 0.05, 2.12);
    pupL.parent = pupR.parent = root;

    [-0.29, 0.29].forEach((x, i) => {
        const cheek = BABYLON.MeshBuilder.CreateSphere(
            `cheek${i}`,
            { diameter: 0.11, segments: 10 },
            scene,
        );
        cheek.material = cheekMat;
        cheek.scaling.z = 0.32;
        cheek.position.set(x, BOILER_Y - 0.11, 2.12);
        cheek.parent = root;
    });

    const smilePoints = [];
    for (let i = 0; i <= 12; i++) {
        const p = i / 12;
        const x = -0.15 + p * 0.3;
        const y = -Math.sin(p * Math.PI) * 0.06;
        smilePoints.push(new BABYLON.Vector3(x, y, 0));
    }
    const smile = BABYLON.MeshBuilder.CreateTube(
        "smile",
        { path: smilePoints, radius: 0.018, tessellation: 8 },
        scene,
    );
    smile.material = smileMat;
    smile.position.set(0, BOILER_Y - 0.13, 2.13);
    smile.parent = root;

    // ── Headlight (SpotLight, starts disabled) ────────────────────────────────
    const headlight = new BABYLON.SpotLight(
        "headlight",
        new BABYLON.Vector3(0, BOILER_Y + BOILER_DIAMETER / 2 + 0.1, 1.95), // position on front of train
        new BABYLON.Vector3(0, -0.15, 1), // direction: forward and slightly down
        Math.PI / 4, // angle cone
        4, // exponent (falloff)
        scene,
    );
    headlight.diffuse = new BABYLON.Color3(1, 0.95, 0.7);
    headlight.intensity = 1.8;
    headlight.range = 25;
    headlight.parent = root;
    headlight.setEnabled(false);
    let headlightOn = false;

    // ── Shadow casters ────────────────────────────────────────────────────────
    if (shadowGen) {
        [
            body,
            belly,
            footplate,
            nose,
            smokeboxDoor,
            cab,
            cabBaseTrim,
            roof,
            chimney,
            chimneyLip,
            dome,
            bell,
            headlampShell,
            ...wheels,
            ...sideRods,
        ].forEach((m) => shadowGen.addShadowCaster(m));
    }

    // ── Speed line system ─────────────────────────────────────────────────────
    const speedLinePs = createSpeedLineSystem(scene, root);
    const designDefaults = {
        bodyColor: "#19a8bd",
        cabColor: "#f56152",
        roofColor: "#2e8057",
        trimColor: "#fa8c2e",
        wheelColor: "#382947",
        brassColor: "#faba33",
        boilerScale: 1,
        cabScale: 1,
        chimneyScale: 1,
        wheelScale: 1,
        showBell: true,
        showFace: true,
    };
    let currentDesign = { ...designDefaults };

    const bodyParts = [body, belly, nose];
    const cabParts = [cab, cabBaseTrim];
    const wheelParts = wheels;
    const faceParts = [smokeboxDoor, eyeL, eyeR, pupL, pupR, smile];
    const cheekParts = root.getChildMeshes().filter((mesh) => mesh.name.startsWith("cheek"));
    const bellParts = [bell, bellHandle];
    const boilerBands = root.getChildMeshes().filter((mesh) => mesh.name.startsWith("boilerBand"));
    const frontBuffers = root.getChildMeshes().filter((mesh) => mesh.name.startsWith("frontBuffer"));
    const editableParts = {
        boiler: bodyParts,
        cab: [cab, cabBaseTrim, roof],
        stack: [chimney, chimneyLip],
        wheels: wheelParts,
        trim: [dome, bell, bellHandle, headlampShell, lampGlass, ...boilerBands],
        face: [...faceParts, ...cheekParts],
        stackPipe: [chimney],
        stackLip: [chimneyLip],
        dome: [dome],
        bell: bellParts,
        headlamp: [headlampShell, lampGlass],
        boilerBands,
        frontBuffers,
        frontCoupler: [coupler],
    };
    const baseTransforms = _captureBaseTransforms(editableParts);

    // ── State ─────────────────────────────────────────────────────────────────
    let t = 0;
    let speed = CRUISE_SPEED;
    let targetSpeed = CRUISE_SPEED;
    let rodPhase = 0;
    let mood = "happy"; // 'happy' | 'excited' | 'sleepy'
    let waveTimer = 0; // countdown for wave animation
    let builderMode = false;

    // ── Controller object ─────────────────────────────────────────────────────
    const controller = {
        get position() {
            return root.position.clone();
        },
        get t() {
            return t;
        },
        get speed() {
            return speed;
        },
        get builderMode() {
            return builderMode;
        },

        accelerate(delta) {
            targetSpeed = Math.max(
                MIN_SPEED,
                Math.min(MAX_SPEED, targetSpeed + delta),
            );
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
            const chord = getCurrentChordTones();
            const freqs = [392.00, 587.33, 784.00].map(f => snapToChord(f, chord));
            playWhistle(freqs);
            Reactions.emit("whistle", { trainT: t });
        },

        horn() {
            initAudio();
            playHorn();
            const tipWorld = chimneyTip.getAbsolutePosition();
            createConfettiBurst(scene, tipWorld);
            Reactions.emit("horn", { trainT: t });
        },

        toggleHeadlight() {
            headlightOn = !headlightOn;
            headlight.setEnabled(headlightOn);
        },

        wave() {
            initAudio();
            playWaveSound();
            waveTimer = 0.5; // seconds of wave animation
            createSparkleBurst(
                scene,
                root.position.add(new BABYLON.Vector3(0, 1.5, 0)),
            );
        },

        setBuilderMode(enabled) {
            builderMode = Boolean(enabled);
            if (builderMode) {
                speed = 0;
                targetSpeed = 0;
                speedLinePs.emitRate = 0;
            } else {
                targetSpeed = CRUISE_SPEED;
            }
        },

        setPartSelectHandler() {
            // The current mesh assembly does not expose per-mesh picking hooks.
            // Keep this method so the editor can integrate without hard failures.
        },

        applyDesign(nextDesign = {}) {
            currentDesign = { ...currentDesign, ...nextDesign };
            _resetBaseTransforms(baseTransforms);

            _setColor(bodyMat, currentDesign.bodyColor);
            _setColor(cabMat, currentDesign.cabColor);
            _setColor(roofMat, currentDesign.roofColor);
            _setColor(trimMat, currentDesign.trimColor);
            _setColor(wheelMat, currentDesign.wheelColor);
            _setColor(brassMat, currentDesign.brassColor);

            const boilerScale = _clamp(currentDesign.boilerScale, 0.78, 1.28);
            const cabScale = _clamp(currentDesign.cabScale, 0.78, 1.28);
            const chimneyScale = _clamp(currentDesign.chimneyScale, 0.7, 1.45);
            const wheelScale = _clamp(currentDesign.wheelScale, 0.82, 1.25);

            bodyParts.forEach((mesh) => {
                mesh.scaling.x = (mesh === body || mesh === nose) ? 1.25 * boilerScale : boilerScale;
                mesh.scaling.y = mesh === body ? 1 : boilerScale;
                mesh.scaling.z = boilerScale;
            });
            belly.scaling.z = 0.92 + boilerScale * 0.08;

            cabParts.forEach((mesh) => {
                mesh.scaling.x = cabScale;
                mesh.scaling.y = cabScale;
                mesh.scaling.z = cabScale;
            });
            roof.scaling.set(0.96 + cabScale * 0.04, 1, 0.96 + cabScale * 0.04);

            chimney.scaling.y = chimneyScale;
            chimneyLip.position.y = BOILER_Y + BOILER_DIAMETER / 2 + 0.55 * chimneyScale;
            chimneyTip.position.y = BOILER_Y + BOILER_DIAMETER / 2 + 0.66 * chimneyScale;

            wheelParts.forEach((mesh) => {
                mesh.scaling.setAll(wheelScale);
            });

            bellParts.forEach((mesh) => mesh.setEnabled(Boolean(currentDesign.showBell)));
            [...faceParts, ...cheekParts].forEach((mesh) => mesh.setEnabled(Boolean(currentDesign.showFace)));
            _applyEditorTransforms(editableParts, baseTransforms, currentDesign);
        },

        getDesign() {
            return { ...currentDesign };
        },

        getDesignDefaults() {
            return { ...designDefaults };
        },

        update(dt) {
            if (builderMode) {
                const { position, tangent } = getTrackState(t);
                root.position.copyFrom(position);
                root.rotation.y = Math.atan2(tangent.x, tangent.z);
                root.rotation.x =
                    -Math.atan2(
                        tangent.y,
                        Math.sqrt(tangent.x * tangent.x + tangent.z * tangent.z),
                    ) * 0.6;
                updateAudio(dt, 0);
                speedLinePs.emitRate = 0;
                return;
            }

            // Smooth speed (faster lerp: 8 instead of 3 → ~125ms response)
            speed += (targetSpeed - speed) * Math.min(1, dt * 8);

            // Advance position
            t = advanceT(t, speed, dt);

            const { position, tangent } = getTrackState(t);

            root.position.copyFrom(position);

            // Align to track tangent
            const angle = Math.atan2(tangent.x, tangent.z);
            root.rotation.y = angle;

            // Slight pitch from track gradient
            root.rotation.x =
                -Math.atan2(
                    tangent.y,
                    Math.sqrt(tangent.x * tangent.x + tangent.z * tangent.z),
                ) * 0.6;

            // Rotate wheels
            const wheelRot = (speed / DRIVER_WHEEL_RADIUS) * dt;
            rodPhase += wheelRot;
            wheels.forEach((w) => {
                const radius = w.metadata?.radius ?? SMALL_WHEEL_RADIUS;
                w.rotation.x += (speed / radius) * dt;
            });
            sideRods.forEach((rod, i) => {
                const phase = rodPhase + i * Math.PI;
                rod.position.z = 0.2 + Math.sin(phase) * 0.08;
                rod.position.y = RAIL_TOP_Y + 0.26 + Math.cos(phase) * 0.018;
            });

            updateAudio(dt, speed);

            // Speed lines — only visible above speed 6
            const speedLineFactor = Math.max(
                0,
                (Math.abs(speed) - 6) / (MAX_SPEED - 6),
            );
            speedLinePs.emitRate = speedLineFactor * 45;

            // Wave animation countdown
            if (waveTimer > 0) {
                waveTimer -= dt;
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
                    mood = "sleepy";
                    pupL.scaling.y = pupR.scaling.y = 0.4;
                    eyeL.scaling.y = eyeR.scaling.y = 0.55;
                    smile.scaling.y = 0.25;
                } else if (spd > 5.5) {
                    mood = "excited";
                    pupL.scaling.setAll(1.3);
                    pupR.scaling.setAll(1.3);
                    eyeL.scaling.setAll(1.15);
                    eyeR.scaling.setAll(1.15);
                    smile.scaling.y = 0.6;
                } else {
                    mood = "happy";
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
    m.diffuseColor = new BABYLON.Color3(r, g, b);
    m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.12);
    m.specularPower = 48;

    // Soft fresnel rim — painted-toy edge glow
    m.emissiveFresnelParameters = new BABYLON.FresnelParameters();
    m.emissiveFresnelParameters.bias = 0.05;
    m.emissiveFresnelParameters.power = 2.5;
    m.emissiveFresnelParameters.leftColor = new BABYLON.Color3(
        r * 0.3,
        g * 0.3,
        b * 0.3,
    );
    m.emissiveFresnelParameters.rightColor = BABYLON.Color3.Black();

    return m;
}

function _setColor(material, hex) {
    const color = BABYLON.Color3.FromHexString(hex);
    material.diffuseColor = color;
    material.emissiveFresnelParameters.leftColor = new BABYLON.Color3(
        color.r * 0.3,
        color.g * 0.3,
        color.b * 0.3,
    );
}

function _clamp(value, min, max) {
    return Math.max(min, Math.min(max, Number(value)));
}

function _captureBaseTransforms(parts) {
    const base = new Map();
    Object.values(parts).flat().forEach((mesh) => {
        if (base.has(mesh)) return;
        base.set(mesh, {
            position: mesh.position.clone(),
            rotation: mesh.rotation.clone(),
            scaling: mesh.scaling.clone(),
        });
    });
    return base;
}

function _resetBaseTransforms(baseTransforms) {
    baseTransforms.forEach((base, mesh) => {
        mesh.position.copyFrom(base.position);
        mesh.rotation.copyFrom(base.rotation);
        mesh.scaling.copyFrom(base.scaling);
    });
}

function _applyEditorTransforms(parts, baseTransforms, design) {
    Object.entries(parts).forEach(([partId, meshes]) => {
        const move = new BABYLON.Vector3(
            _clamp(design[`${partId}MoveX`] ?? 0, -0.8, 0.8),
            _clamp(design[`${partId}MoveY`] ?? 0, -0.8, 0.8),
            _clamp(design[`${partId}MoveZ`] ?? 0, -0.8, 0.8),
        );
        const scale = new BABYLON.Vector3(
            _clamp(design[`${partId}ScaleX`] ?? 1, 0.35, 1.8),
            _clamp(design[`${partId}ScaleY`] ?? 1, 0.35, 1.8),
            _clamp(design[`${partId}ScaleZ`] ?? 1, 0.35, 1.8),
        );
        const rotate = new BABYLON.Vector3(
            BABYLON.Tools.ToRadians(_clamp(design[`${partId}RotateX`] ?? 0, -180, 180)),
            BABYLON.Tools.ToRadians(_clamp(design[`${partId}RotateY`] ?? 0, -180, 180)),
            BABYLON.Tools.ToRadians(_clamp(design[`${partId}RotateZ`] ?? 0, -180, 180)),
        );

        meshes.forEach((mesh) => {
            if (!baseTransforms.has(mesh)) return;
            const position = mesh.position.clone();
            const rotation = mesh.rotation.clone();
            const scaling = mesh.scaling.clone();
            mesh.position.copyFrom(position).addInPlace(move);
            mesh.scaling.set(
                scaling.x * scale.x,
                scaling.y * scale.y,
                scaling.z * scale.z,
            );
            mesh.rotation.set(
                rotation.x + rotate.x,
                rotation.y + rotate.y,
                rotation.z + rotate.z,
            );
        });
    });
}
