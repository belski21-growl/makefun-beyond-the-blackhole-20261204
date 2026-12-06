// astronaut.js - M10 third-person astronaut for BBH on-foot play.
// Adapted pattern from NYX astronaut.js (same rig layout and gait math:
// hips 0.94, torso capsule, shoulder/elbow pivots, hip/knee pivots,
// phase-driven thigh swing + knee bend + opposite arm swing + bob +
// lean + idle breathe), rebuilt as original BBH code for the global
// THREE build (three.min.js, no module import) and restyled to the BBH
// palette: white shell, cyan visor glow (0x55d9e8), orange accents
// (0xffc857), dark joints. Flat shading for a stylized faceted look
// that matches the colorful BBH worlds. No Math.random anywhere.
// Height 1.86, radius 0.38, same as NYX so camera numbers transfer.

const DIM = {
  hipHeight: 0.94,
  thigh: 0.44,
  shin: 0.40,
  bootH: 0.12,
  torsoH: 0.52,
  shoulderY: 1.42,
  shoulderX: 0.315,
  headY: 1.65,
  headR: 0.205,
};

const STRIDE = 1.5;

function makeMats() {
  return {
    shell: new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.6, metalness: 0.05, flatShading: true }),
    shellWarm: new THREE.MeshStandardMaterial({ color: 0xd7dee6, roughness: 0.7, metalness: 0.05, flatShading: true }),
    joint: new THREE.MeshStandardMaterial({ color: 0x2a3648, roughness: 0.5, metalness: 0.4, flatShading: true }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d2733, roughness: 0.55, metalness: 0.3, flatShading: true }),
    visor: new THREE.MeshStandardMaterial({
      color: 0x0a2e3a, roughness: 0.2, metalness: 0.5,
      emissive: new THREE.Color(0x55d9e8), emissiveIntensity: 0.55, flatShading: true,
    }),
    accent: new THREE.MeshStandardMaterial({ color: 0xffc857, roughness: 0.55, metalness: 0.1, flatShading: true }),
    accentPink: new THREE.MeshStandardMaterial({ color: 0xff6fa5, roughness: 0.55, metalness: 0.1, flatShading: true }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0x55d9e8, emissive: new THREE.Color(0x55d9e8),
      emissiveIntensity: 1.8, roughness: 0.3,
    }),
    // Handheld scanner (M10 follow-up): dim screen + emitter at idle,
    // bright cyan while a scan is running. Intensities are driven by
    // api.setScanning, never by the render loop.
    screen: new THREE.MeshStandardMaterial({
      color: 0x0a2e3a, roughness: 0.25, metalness: 0.2,
      emissive: new THREE.Color(0x55d9e8), emissiveIntensity: 0.25,
    }),
    emitter: new THREE.MeshStandardMaterial({
      color: 0x0a2e3a, roughness: 0.2, metalness: 0.4,
      emissive: new THREE.Color(0x55d9e8), emissiveIntensity: 0.15,
    }),
  };
}

function mesh(geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  return m;
}

function segment(len, radius, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.02, len - radius * 2), 4, 10), mat);
  m.position.y = -len / 2;
  g.add(m);
  return g;
}

export function createAstronaut() {
  const mats = makeMats();
  const root = new THREE.Group();
  root.name = 'astronaut';

  const rig = new THREE.Group();
  root.add(rig);

  // Soft blob shadow so the feet read as planted on the ground. M15-A:
  // the real shadow map is now the main shadow, so the blob is only a
  // faint grounding hint (opacity 0.35 down to 0.18).
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  root.add(blob);

  const hips = new THREE.Group();
  hips.position.y = DIM.hipHeight;
  rig.add(hips);

  hips.add(mesh(new THREE.CapsuleGeometry(0.20, 0.12, 4, 12), mats.shellWarm, 0, 0.02, 0));
  hips.add(mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 14), mats.joint, 0, 0.09, 0));
  hips.add(mesh(new THREE.BoxGeometry(0.11, 0.07, 0.03), mats.accent, 0, 0.09, 0.205));

  const torso = new THREE.Group();
  hips.add(torso);

  const chest = mesh(new THREE.CapsuleGeometry(0.235, DIM.torsoH - 0.3, 6, 14), mats.shell, 0, 0.30, 0);
  chest.scale.set(1.06, 1.0, 0.82);
  torso.add(chest);
  // Chest plate + control panel + lamps, so the front reads at a glance.
  const plate = mesh(new THREE.BoxGeometry(0.26, 0.20, 0.04), mats.shellWarm, 0, 0.34, 0.185);
  plate.rotation.x = -0.06;
  torso.add(plate);
  torso.add(mesh(new THREE.BoxGeometry(0.13, 0.09, 0.03), mats.dark, 0, 0.36, 0.212));
  torso.add(mesh(new THREE.BoxGeometry(0.05, 0.03, 0.015), mats.lamp, -0.028, 0.37, 0.232));
  torso.add(mesh(new THREE.BoxGeometry(0.03, 0.015, 0.012), mats.accent, 0.03, 0.345, 0.232));
  // Orange stripe across the chest, the BBH signature accent.
  torso.add(mesh(new THREE.BoxGeometry(0.40, 0.035, 0.02), mats.accent, 0, 0.52, 0.16));

  // Backpack: dark pack, two oxygen tanks, antenna, lamp.
  const pack = mesh(new THREE.BoxGeometry(0.36, 0.44, 0.20), mats.dark, 0, 0.33, -0.235);
  pack.rotation.x = 0.03;
  torso.add(pack);
  const tankGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.34, 10);
  torso.add(mesh(tankGeo, mats.shellWarm, -0.09, 0.33, -0.35));
  torso.add(mesh(tankGeo, mats.shellWarm, 0.09, 0.33, -0.35));
  torso.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6), mats.joint, 0.14, 0.62, -0.30));
  torso.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), mats.lamp, 0.14, 0.75, -0.30));
  torso.add(mesh(new THREE.CapsuleGeometry(0.085, 0.14, 3, 10), mats.shellWarm, 0, 0.55, -0.02));

  const head = new THREE.Group();
  head.position.y = 0.60;
  torso.add(head);
  head.add(mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.09, 14), mats.joint, 0, 0.02, 0));
  const dome = mesh(new THREE.SphereGeometry(DIM.headR, 20, 16), mats.shell, 0, 0.20, 0);
  dome.scale.set(1.0, 1.04, 0.98);
  head.add(dome);
  // Visor: glowing cyan bubble on the front of the helmet.
  const visor = mesh(new THREE.SphereGeometry(0.185, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.visor, 0, 0.21, 0.055);
  visor.scale.set(1.0, 0.86, 0.92);
  visor.rotation.x = Math.PI * 0.52;
  head.add(visor);
  head.add(mesh(new THREE.BoxGeometry(0.10, 0.05, 0.05), mats.dark, 0, 0.34, 0.14));
  head.add(mesh(new THREE.BoxGeometry(0.045, 0.02, 0.02), mats.lamp, 0, 0.335, 0.172));
  head.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), mats.joint, 0.16, 0.30, -0.02));

  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * DIM.shoulderX, 0.52, 0);
    torso.add(shoulder);
    shoulder.add(mesh(new THREE.SphereGeometry(0.095, 12, 10), mats.joint, 0, 0, 0));
    const upper = segment(0.30, 0.075, mats.shell);
    shoulder.add(upper);
    upper.add(mesh(new THREE.CapsuleGeometry(0.082, 0.10, 3, 10), mats.shellWarm, 0, -0.05, 0));
    upper.add(mesh(new THREE.TorusGeometry(0.076, 0.014, 6, 12), mats.accent, 0, -0.16, 0));
    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    upper.add(elbow);
    elbow.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), mats.joint, 0, 0, 0));
    const fore = segment(0.27, 0.066, mats.shellWarm);
    elbow.add(fore);
    const glove = mesh(new THREE.CapsuleGeometry(0.068, 0.06, 4, 10), mats.dark, 0, -0.27, 0.005);
    glove.scale.set(1.0, 1.0, 1.25);
    elbow.add(glove);
    return { shoulder, upper, elbow };
  }

  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, -0.02, 0);
    hips.add(hip);
    const thigh = segment(DIM.thigh, 0.098, mats.shell);
    hip.add(thigh);
    thigh.add(mesh(new THREE.CapsuleGeometry(0.104, 0.10, 3, 10), mats.shellWarm, 0, -0.03, 0));
    const knee = new THREE.Group();
    knee.position.y = -DIM.thigh;
    thigh.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(0.088, 10, 8), mats.joint, 0, 0, 0));
    knee.add(mesh(new THREE.BoxGeometry(0.13, 0.07, 0.03), mats.accent, 0, 0.01, 0.085));
    const shin = segment(DIM.shin, 0.082, mats.shellWarm);
    knee.add(shin);
    shin.add(mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.10, 10), mats.joint, 0, -0.30, 0));
    const boot = mesh(new THREE.BoxGeometry(0.155, DIM.bootH, 0.27), mats.dark, 0, -0.42, 0.045);
    knee.add(boot);
    knee.add(mesh(new THREE.BoxGeometry(0.145, 0.035, 0.075), mats.joint, 0, -0.462, 0.155));
    return { hip, thigh, knee };
  }

  const armL = buildArm(-1);
  const armR = buildArm(1);
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Handheld scanner (M10 follow-up): a physical gadget parented to
  // the RIGHT forearm, so it rides the arm swing, the idle bob and the
  // scan raise. Grip in the glove, body along the forearm, screen on
  // the back face (toward the TPS camera), antenna on top, emitter tip
  // at the far end. The beam is a child of the device pointing along
  // the forearm's extended direction (local -Y): hidden at idle, a
  // cyan streak while scanning, when the raised arm aims it level.
  const device = new THREE.Group();
  device.position.set(0, -0.28, 0.05);
  armR.elbow.add(device);
  device.add(mesh(new THREE.BoxGeometry(0.07, 0.12, 0.07), mats.dark, 0, -0.02, 0));
  device.add(mesh(new THREE.BoxGeometry(0.10, 0.16, 0.06), mats.shellWarm, 0, -0.12, 0.02));
  device.add(mesh(new THREE.BoxGeometry(0.10, 0.02, 0.065), mats.accent, 0, -0.05, 0.02));
  const screenMesh = mesh(new THREE.BoxGeometry(0.08, 0.10, 0.012), mats.screen, 0, -0.12, -0.015);
  device.add(screenMesh);
  device.add(mesh(new THREE.BoxGeometry(0.05, 0.02, 0.012), mats.lamp, 0, -0.09, -0.022));
  const antenna = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), mats.joint, 0.035, 0.0, 0.01);
  device.add(antenna);
  const antennaTip = mesh(new THREE.SphereGeometry(0.016, 8, 8), mats.emitter, 0.035, 0.065, 0.01);
  device.add(antennaTip);
  const emitterTip = mesh(new THREE.SphereGeometry(0.03, 10, 10), mats.emitter, 0, -0.22, 0.03);
  device.add(emitterTip);
  device.add(mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.05, 8), mats.joint, 0, -0.20, 0.03));
  // Beam: a cone that WIDENS away from the emitter (narrow at the
  // hand, wide at the far end). A constant thin cylinder is invisible
  // from the TPS camera directly behind it (foreshortened to a dot);
  // the widening cone reads as a bright glow disc around the aim
  // point even from straight behind. Same for the faint halo.
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x55d9e8, transparent: true, opacity: 0.55, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.35, 7, 12, 1, true), beamMat);
  beam.position.set(0, -0.22 - 3.5, 0.03);
  beam.visible = false;
  device.add(beam);
  const beamHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.60, 7, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x55d9e8, transparent: true, opacity: 0.10, depthWrite: false })
  );
  beamHalo.position.copy(beam.position);
  beamHalo.visible = false;
  device.add(beamHalo);

  const state = {
    phase: 0,
    gait: 0,
    lean: 0,
    lift: 0,
    liftTimer: 0,
    idleT: 0,
  };

  const api = {
    // Recolor the suit accent stripe per planet so the astronaut reads
    // as part of each world: cyan Nexus, pink Donutopia, green Hollowveil.
    setAccent(hex) {
      mats.accent.color.setHex(hex);
    },
    update(dt, speed) {
      const s = Math.max(0, speed || 0);
      // M15-A Item 2: slope tilt published by planet.js (target root
      // tilt). Torso + head counter-rotate against it so the upper
      // body stays nearer upright while the boots follow the ground.
      const st = root.userData.slopeTilt || { x: 0, z: 0 };
      state.idleT += dt;
      const targetGait = s < 0.15 ? 0 : 1;
      state.gait += (targetGait - state.gait) * Math.min(1, dt * 7);
      const g = state.gait;
      if (s > 0.05) {
        state.phase += (s * dt * Math.PI * 2) / STRIDE;
      }
      if (state.phase > Math.PI * 2) state.phase -= Math.PI * 2;
      const walking = Math.min(1, Math.max(0, g));
      const swing = 0.55 * walking;
      const kneeBend = 0.95 * walking;
      const armSwing = 0.45 * walking;
      const p = state.phase;
      const sinP = Math.sin(p);
      const cosP = Math.cos(p);
      legL.thigh.rotation.x = sinP * swing;
      legR.thigh.rotation.x = -sinP * swing;
      // M14b: idle knee bend 0.06 pitched each boot sole 0.06 rad off
      // the ground (0.016 corner spread), which buried the toe up to
      // 0.015 on the Hollowveil steepest slope. 0.02 keeps a natural
      // slight bend while the sole stays near parallel to the ground.
      legL.knee.rotation.x = 0.02 + Math.max(0, -sinP) * kneeBend;
      legR.knee.rotation.x = 0.02 + Math.max(0, sinP) * kneeBend;
      legL.hip.rotation.z = 0.02;
      legR.hip.rotation.z = -0.02;
      armL.shoulder.rotation.x = -sinP * armSwing;
      armR.shoulder.rotation.x = sinP * armSwing;
      armL.shoulder.rotation.z = -0.10 - 0.03 * g;
      armR.shoulder.rotation.z = 0.10 + 0.03 * g;
      armL.elbow.rotation.x = -0.28 - 0.22 * walking;
      armR.elbow.rotation.x = -0.28 - 0.22 * walking;
      // Scanner raise: right arm lifts when a pulse fires. The lift
      // is tuned so the raised forearm aims about 10 deg BELOW level:
      // the beam then drops toward the ground ahead instead of the
      // sky, so it reads as a streak from the behind-camera instead
      // of a foreshortened dot.
      state.liftTimer = Math.max(0, state.liftTimer - dt);
      const targetLift = state.liftTimer > 0 ? 1 : 0;
      state.lift += (targetLift - state.lift) * Math.min(1, dt * 7);
      const lift = state.lift;
      armR.shoulder.rotation.x -= lift * 0.85;
      armR.elbow.rotation.x -= lift * 0.27;
      armL.shoulder.rotation.x += lift * 0.15;
      torso.rotation.x = -lift * 0.05 - st.x * 0.55;
      torso.rotation.z = -st.z * 0.55;
      // Bob while walking, gentle breathe while idle. M12a: the old
      // bob (-0.034) pushed the planted foot 0.034 into the ground on
      // every stride, on top of the 0.06 plaza burial. 0.012 keeps the
      // gait readable while the 0.02 sole clearance in planet.js keeps
      // the boot sole above the surface at all times.
      const bob = -0.012 * walking * Math.abs(sinP);
      const breathe = Math.sin(state.idleT * 1.6) * 0.008 * (1 - walking);
      rig.position.y = bob + breathe;
      const targetLean = 0.10 * walking;
      state.lean += (targetLean - state.lean) * Math.min(1, dt * 5);
      rig.rotation.x = state.lean;
      rig.rotation.z = cosP * 0.02 * walking;
      // Idle: head looks around slowly, torso sways a touch. M15-A:
      // the head counter-rotates against the slope too (added to the
      // idle sway, never replacing it).
      if (walking < 0.2 && lift < 0.2) {
        head.rotation.y = Math.sin(state.idleT * 0.35) * 0.22;
        head.rotation.x = Math.sin(state.idleT * 0.52) * 0.05 - st.x * 0.20;
        armL.shoulder.rotation.x += Math.sin(state.idleT * 1.6) * 0.02;
        armR.shoulder.rotation.x -= Math.sin(state.idleT * 1.6) * 0.02;
        torso.rotation.y = Math.sin(state.idleT * 0.22) * 0.05;
      } else {
        head.rotation.y *= 1 - Math.min(1, dt * 4);
        head.rotation.x += (-st.x * 0.20 - head.rotation.x) * Math.min(1, dt * 4);
        torso.rotation.y *= 1 - Math.min(1, dt * 4);
      }
    },
    raiseArm(hold) {
      state.liftTimer = Math.max(state.liftTimer, hold || 0.9);
    },
    // Scanner device state: idle = dim screen, dark emitter, no beam;
    // scanning = bright screen + emitter + beam from the device.
    setScanning(active) {
      mats.screen.emissiveIntensity = active ? 1.6 : 0.25;
      mats.emitter.emissiveIntensity = active ? 2.5 : 0.15;
      beam.visible = !!active;
      beamHalo.visible = !!active;
    },
    isScanning() { return beam.visible; },
    getEmitterWorldPos(target) {
      return emitterTip.getWorldPosition(target || new THREE.Vector3());
    },
    get lift() { return state.lift; },
    get phase() { return state.phase; },
    get gait() { return state.gait; },
  };

  root.userData.api = api;
  root.userData.isAstronaut = true;
  root.userData.height = 1.86;
  root.userData.radius = 0.38;

  api.update(0, 0);

  return root;
}
