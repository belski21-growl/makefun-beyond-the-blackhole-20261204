// planet.js - On-foot planet view (M4/M5). Nexus Prime, Donutopia and
// Hollowveil all have real terrain plus zone content from terrain.js,
// nexus.js, donut.js and hollow.js. Terrain is cached per planet so
// switching planets reuses the built ground.
// Mouse look is manual drag (OrbitControls is NOT in vendor/three.min.js,
// never use it). The camera follows the terrain height: eye level is
// always terrain height + 1.7, never floating and never underground.

import { PLANET_DATA, getZone } from './planetdata.js';
import { createTerrain, clampToBounds, mulberry32 } from './terrain.js';
import { buildNexusZone } from './nexus.js';
import { buildDonutZone } from './donut.js';
import { buildHollowZone } from './hollow.js';
import { buildToonZone } from './toon.js';
import { buildLetterZone } from './letter.js';
import { createAstronaut } from './astronaut.js';

export function createPlanetView(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 10000);
  camera.position.set(0, 10, 0);

  const ambientLight = new THREE.AmbientLight(0x404040);
  scene.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(0x8fb8d8, 0x2a2f3a, 0.25);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.position.set(100, 100, 50);
  scene.add(sunLight);
  scene.add(sunLight.target); // M15-A: target must be in the scene
  // M15-A: one per-scene foot light that follows the player (colour
  // and intensity set per planet in landOn, PLANET_SKIES untouched).
  const footLight = new THREE.PointLight(0x55d9e8, 0.55, 26, 1.5);
  scene.add(footLight);

  // Black hole placeholder: plain dark sphere. Moved up into the sky as
  // a distant feature on real terrain, back to the origin for the
  // placeholder planets. fog:false so the planet fog never swallows it.
  const blackHole = new THREE.Mesh(
    new THREE.SphereGeometry(5, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.8, fog: false })
  );
  blackHole.position.set(0, 0, 0);
  scene.add(blackHole);
  // Accretion ring around the distant black hole, real terrain only.
  // Radius 40 so the ring clears the scaled sphere (radius 30) and
  // actually shows; the old radius 26 hid inside the sphere.
  const bhDisk = new THREE.Mesh(
    new THREE.TorusGeometry(40, 3.5, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xff9a3d, transparent: true, opacity: 0.75, fog: false })
  );
  bhDisk.rotation.x = Math.PI / 2.4;
  bhDisk.position.set(0, 80, -220);
  bhDisk.visible = false;
  scene.add(bhDisk);

  // Seeded starfield dome, so the night sky is never an empty black
  // sheet. fog:false, far outside the planet fog range.
  (function addStars() {
    const rng = mulberry32(90210);
    const count = 600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const e = Math.asin(rng() * 0.95 + 0.05);
      const r = 700 + rng() * 200;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false,
      transparent: true, opacity: 0.85,
    }));
    scene.add(stars);
  })();

  // Planet placeholder (M3). Hidden on Nexus once real terrain exists.
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 32),
    new THREE.MeshStandardMaterial({ color: 0x228B22, roughness: 0.8, metalness: 0.2 })
  );
  planet.position.set(0, 0, -30);
  scene.add(planet);

  // M10 third-person astronaut. The player is a visible character now,
  // not a floating eye: the camera sits behind and above the suit and
  // the astronaut walks the terrain. Camera numbers follow the NYX
  // pattern (lerped focus, orbit yaw/pitch, terrain clearance) but the
  // distance is shorter because BBH worlds are small (bounds 55 vs
  // NYX 272): dist 4.5 keeps the suit large in frame instead of a dot.
  const astronaut = createAstronaut();
  astronaut.visible = false; // only on foot, never in menu/flight
  astronaut.rotation.order = 'YXZ'; // M12a: yaw, then slope tilt in facing frame
  scene.add(astronaut);
  // M15-A: every suit mesh casts a real shadow (skip the transparent
  // blob disc, which is only a soft grounding hint now).
  astronaut.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m.transparent)) o.castShadow = true;
  });
  astronaut.userData.slopeTilt = { x: 0, z: 0 };
  const astroApi = astronaut.userData.api;
  // Player ground position (feet). The camera never stores the player.
  // M14b grounding: the root Y is the visible ground at the CENTER of
  // the feet plus a 0.01 sole clearance, and the suit tilts to the full
  // local slope (clamp 0.80 rad). M12a used the HIGHEST ground under
  // the footprint instead, which fixed boot burial but over-raised the
  // root on slopes: the tilted boots sit at cos(tilt) times their
  // lateral offset, not the full offset, so the downhill boot floated
  // up to 0.294 on the Hollowveil steepest slope (corner-gap probe,
  // M14b baseline) while the uphill boot still buried 0.067. On a
  // planar slope, center height plus full tilt puts both boot soles
  // exactly on the ground plane (the tilt makes the feet plane
  // parallel to the ground), so the max sample is not needed. The tilt
  // clamp must cover the steepest real slope: Hollowveil max gradient
  // 0.914 (42.4 deg, 0.741 rad at (52,-6); 0.906 at the playable
  // steepest (23.5,39)), Donutopia 0.549, so 0.80 rad covers every
  // planet with margin. The plaza disc top is still handled:
  // groundHeight returns the disc top inside the plaza, so the center
  // sample never buries the boots there.
  const SOLE_CLEARANCE = 0.01;
  function groundUnderFeet(x, z, facingAngle) {
    const t = terrain;
    if (!t) return 0;
    const gh = t.groundHeight || t.heightAt;
    return gh(x, z) + SOLE_CLEARANCE;
  }
  const player = new THREE.Vector3(0, 0, 0);
  const playerChest = new THREE.Vector3(0, 1.2, 0);
  // Facing of the suit, eased toward the movement direction.
  let facing = 0;
  // M15-A: smoothed slope tilt (lerp toward the target at 5/s, so the
  // suit does not snap over terrain noise; steady state unchanged).
  let tiltXCur = 0, tiltZCur = 0;
  // M15-A: snap the smoothed tilt to the local slope at once. Used on
  // teleport and landing, where the position jumps discontinuously and
  // lerping across the jump would leave the suit tilted wrong for
  // seconds (in headless SwiftShader game time runs ~0.2x wall time,
  // so a 1 s wait is only ~2 frames of lerp).
  function snapTilt() {
    if (!terrain) return;
    const gh = terrain.groundHeight || terrain.heightAt;
    const fx = Math.sin(facing), fz = Math.cos(facing);
    const rx = Math.cos(facing), rz = -Math.sin(facing);
    const gF = gh(player.x + fx * 0.5, player.z + fz * 0.5);
    const gB = gh(player.x - fx * 0.5, player.z - fz * 0.5);
    const gR = gh(player.x + rx * 0.5, player.z + rz * 0.5);
    const gL = gh(player.x - rx * 0.5, player.z - rz * 0.5);
    const clampTilt = (v) => Math.max(-0.80, Math.min(0.80, v));
    tiltXCur = -clampTilt(Math.atan2(gF - gB, 1.0));
    tiltZCur = clampTilt(Math.atan2(gR - gL, 1.0));
    astronaut.rotation.x = tiltXCur;
    astronaut.rotation.z = tiltZCur;
    astronaut.userData.slopeTilt = { x: tiltXCur, z: tiltZCur };
  }
  let speedNow = 0;
  const TPS = {
    dist: 4.5,
    pitch: 0.32, // ~18 deg, same as NYX default
    pitchMin: -0.05,
    pitchMax: 1.0,
    focusH: 1.4,
    followRate: 8,
    rotRate: 10,
    walkSpeed: 4.2,
    accelRate: 9,
    clearance: 0.7,
  };
  const ACCENTS = { nexus: 0xffc857, donut: 0xff6fa5, hollow: 0x7be495, toon: 0xffb020, letter: 0xd9a441, astra: 0xff8fb3 };
  const focus = new THREE.Vector3(0, 1.4, 0);
  const camTarget = new THREE.Vector3(0, 3, 5.5);

  function snapCamera() {
    focus.set(player.x, player.y + TPS.focusH, player.z);
    camTarget.set(
      player.x + Math.sin(yaw) * Math.cos(pitch) * TPS.dist,
      player.y + TPS.focusH + Math.sin(pitch) * TPS.dist,
      player.z + Math.cos(yaw) * Math.cos(pitch) * TPS.dist
    );
    camera.position.copy(camTarget);
    camera.lookAt(focus);
  }
  // M12e: the NPC dialog controller is created in main.js and handed
  // in here; the planet view only tells it which zone loaded and feeds
  // it the player feet position every frame.
  let npc = null;
  function setNpc(n) { npc = n; }

  // zones; zoneGroup is rebuilt per zone.
  // M5: one cached terrain per planetId, so switching planets reuses
  // the built ground instead of rebuilding it. `terrain` always points
  // at the active planet's terrain; inactive terrain groups are hidden.
  const terrains = {};
  let terrain = null;
  let zoneGroup = null;
  let activeZoneId = null;

  const TERRAIN_OPTS = {
    nexus: {
      seed: 4101, size: 170, segments: 96, amplitude: 2.2, frequency: 0.045,
      flatRadius: 26, blend: 14, boundsRadius: 55,
      colors: { low: 0x1d2b33, high: 0x2e4a3f, flat: 0x2c3846 },
      plaza: { radius: 26, color: 0x39445a, ringColor: 0x55d9e8 },
      boundaryColor: 0xffc857,
    },
    donut: {
      seed: 5202, size: 170, segments: 96, amplitude: 3.2, frequency: 0.055,
      flatRadius: 26, blend: 14, boundsRadius: 55,
      colors: { low: 0xf2b8d0, high: 0xffe8c9, flat: 0xf7cfe0 },
      plaza: { radius: 26, color: 0xf3d9c8, ringColor: 0xff6fa5 },
      boundaryColor: 0xff6fa5,
    },
    hollow: {
      seed: 6303, size: 170, segments: 96, amplitude: 4.2, frequency: 0.07,
      flatRadius: 20, blend: 10, boundsRadius: 55,
      colors: { low: 0x191423, high: 0x37314a, flat: 0x221d2e },
      boundaryColor: 0x7be495,
    },
    // M12b: Toonworld is saturated cartoon green, Letterverse warm
    // sandstone gold. Same size and bounds as the other planets.
    toon: {
      seed: 9101, size: 170, segments: 96, amplitude: 2.6, frequency: 0.05,
      flatRadius: 26, blend: 14, boundsRadius: 55,
      colors: { low: 0x5da83c, high: 0xa8e07a, flat: 0x8fd35a },
      plaza: { radius: 14, color: 0x8fd35a, ringColor: 0xffb020 },
      boundaryColor: 0xffb020,
    },
    letter: {
      seed: 9201, size: 170, segments: 96, amplitude: 2.4, frequency: 0.05,
      flatRadius: 26, blend: 14, boundsRadius: 55,
      colors: { low: 0x8a7a52, high: 0xd9c08a, flat: 0xbfa76a },
      plaza: { radius: 14, color: 0xc9a86a, ringColor: 0xd9a441 },
      boundaryColor: 0xd9a441,
    },
  };

  function ensureTerrain(planetId) {
    if (terrains[planetId]) return terrains[planetId];
    const t = createTerrain(TERRAIN_OPTS[planetId] || TERRAIN_OPTS.nexus);
    terrains[planetId] = t;
    scene.add(t.group);
    return t;
  }

  function clearZone() {
    if (zoneGroup) {
      scene.remove(zoneGroup);
      zoneGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        }
      });
      zoneGroup = null;
    }
    activeZoneId = null;
  }

  // Movement state (M10 TPS). yaw/pitch now orbit the CAMERA around
  // the astronaut; the suit itself turns toward the movement direction.
  // WASD moves relative to the camera, never relative to the suit.
  let yaw = 0, pitch = TPS.pitch, dragging = false, lastX = 0, lastY = 0;
  let targetYaw = 0, targetPitch = TPS.pitch;
  let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
  let sensitivity = 1;
  const velocity = new THREE.Vector3();
  const moveDir = new THREE.Vector3();

  // Manual mouse-drag orbit: drag circles the camera around the
  // astronaut (yaw/pitch targets, lerped in update). The suit does
  // not turn, and the player does not move, while orbiting.
  const el = renderer.domElement;
  el.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    targetYaw -= (e.clientX - lastX) * 0.004 * sensitivity;
    targetPitch += (e.clientY - lastY) * 0.004 * sensitivity;
    targetPitch = Math.max(TPS.pitchMin, Math.min(TPS.pitchMax, targetPitch));
    lastX = e.clientX; lastY = e.clientY;
  });

  // WASD keys.
  document.addEventListener('keydown', (event) => {
    switch (event.code) {
      case 'KeyW': moveForward = true; break;
      case 'KeyS': moveBackward = true; break;
      case 'KeyA': moveLeft = true; break;
      case 'KeyD': moveRight = true; break;
    }
  });
  document.addEventListener('keyup', (event) => {
    switch (event.code) {
      case 'KeyW': moveForward = false; break;
      case 'KeyS': moveBackward = false; break;
      case 'KeyA': moveLeft = false; break;
      case 'KeyD': moveRight = false; break;
    }
  });

  function update(t, dt) {
    dt = dt === undefined ? 0 : dt;
    t = t === undefined ? 0 : t;
    // Camera-relative WASD. Forward is away from the camera, so W
    // always walks deeper into the frame no matter where the camera is.
    const fwdIn = Number(moveForward) - Number(moveBackward);
    const rightIn = Number(moveRight) - Number(moveLeft);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    moveDir.set(
      -sinY * fwdIn + cosY * rightIn,
      0,
      -cosY * fwdIn - sinY * rightIn
    );
    if (moveDir.lengthSq() > 0) moveDir.normalize();
    const targetSpeed = moveDir.lengthSq() > 0 ? TPS.walkSpeed : 0;
    const rate = targetSpeed > 0 ? TPS.accelRate : 11;
    const k = 1 - Math.exp(-rate * dt);
    velocity.x += (moveDir.x * targetSpeed - velocity.x) * k;
    velocity.z += (moveDir.z * targetSpeed - velocity.z) * k;

    const oldX = player.x;
    const oldZ = player.z;
    player.x += velocity.x * dt;
    player.z += velocity.z * dt;
    if (terrain) {
      clampToBounds(player, terrain.boundsRadius);
      player.y = groundUnderFeet(player.x, player.z, facing);
    } else {
      // Placeholder planets keep the M3 behaviour.
      const distanceToPlanet = Math.sqrt(
        Math.pow(player.x, 2) +
        Math.pow(player.z + 30, 2)
      );
      if (distanceToPlanet > 15) {
        player.x *= 0.99;
        player.z *= 0.99;
      }
      player.y = 0;
    }
    const travelled = Math.hypot(player.x - oldX, player.z - oldZ);
    speedNow = dt > 0 ? travelled / dt : 0;

    // Suit turns smoothly toward the movement direction, never snaps.
    if (speedNow > 0.2) {
      const targetFacing = Math.atan2(velocity.x, velocity.z);
      let diff = targetFacing - facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facing += diff * Math.min(1, dt * 12);
      astronaut.rotation.y = facing;
    }
    astronaut.position.set(player.x, player.y, player.z);
    // M14b slope tilt: lean the suit toward the ground normal so both
    // boots meet a slope instead of one floating. Sampled 0.5 m ahead /
    // behind and left / right of the feet. M12a clamped this to 0.20
    // rad, which left a 0.5 rad mismatch on the Hollowveil steepest
    // slope (0.74 rad) and floated the downhill boot up to 0.294.
    // The clamp is now 0.80 rad: it covers the steepest real slope on
    // any planet (Hollowveil 0.741 rad) with margin, and the terrain
    // is smooth value noise with no cliffs, so a larger lean never
    // lays the suit flat. Flat ground samples 0 tilt.
    if (terrain) {
      const gh = terrain.groundHeight || terrain.heightAt;
      const fx = Math.sin(facing), fz = Math.cos(facing);
      const rx = Math.cos(facing), rz = -Math.sin(facing);
      const gF = gh(player.x + fx * 0.5, player.z + fz * 0.5);
      const gB = gh(player.x - fx * 0.5, player.z - fz * 0.5);
      const gR = gh(player.x + rx * 0.5, player.z + rz * 0.5);
      const gL = gh(player.x - rx * 0.5, player.z - rz * 0.5);
      const clampTilt = (v) => Math.max(-0.80, Math.min(0.80, v));
      const targetX = -clampTilt(Math.atan2(gF - gB, 1.0));
      const targetZ = clampTilt(Math.atan2(gR - gL, 1.0));
      // M15-A Item 2: tilt root stays FULL (clamp 0.80, center ground
      // + 0.01 clearance unchanged), only smoothed. The target tilt is
      // published for astronaut.js, which counter-rotates torso + head.
      const kTilt = 1 - Math.exp(-5 * dt);
      tiltXCur += (targetX - tiltXCur) * kTilt;
      tiltZCur += (targetZ - tiltZCur) * kTilt;
      astronaut.rotation.x = tiltXCur;
      astronaut.rotation.z = tiltZCur;
      astronaut.userData.slopeTilt = { x: targetX, z: targetZ };
    } else {
      astronaut.userData.slopeTilt = { x: 0, z: 0 };
    }
    // M15-A Item 1: the sun follows the player at 80 units along this
    // planet's sun direction, and the foot light rides with the player.
    if (terrain) {
      const sunDir = PLANET_SUN_DIR[activePlanetId] || PLANET_SUN_DIR.nexus;
      sunLight.position.copy(player).addScaledVector(sunDir, 80);
      sunLight.target.position.copy(player);
      sunLight.target.updateMatrixWorld();
      footLight.position.set(player.x + 3, player.y + 4, player.z + 2);
    }
    astroApi.update(dt, speedNow);

    // Camera: lerp yaw/pitch toward the orbit targets, lerp the focus
    // toward the astronaut, then place the camera behind and above.
    const tRot = 1 - Math.exp(-TPS.rotRate * dt);
    yaw += (targetYaw - yaw) * tRot;
    pitch += (targetPitch - pitch) * tRot;
    const tFollow = 1 - Math.exp(-TPS.followRate * dt);
    focus.x += (player.x - focus.x) * tFollow;
    focus.y += (player.y + TPS.focusH - focus.y) * tFollow;
    focus.z += (player.z - focus.z) * tFollow;
    camTarget.set(
      focus.x + Math.sin(yaw) * Math.cos(pitch) * TPS.dist,
      focus.y + Math.sin(pitch) * TPS.dist,
      focus.z + Math.cos(yaw) * Math.cos(pitch) * TPS.dist
    );
    // Never let the camera sink into a hill behind the player.
    if (terrain) {
      const gh = terrain.groundHeight || terrain.heightAt;
      const ground = gh(camTarget.x, camTarget.z);
      if (camTarget.y < ground + TPS.clearance) camTarget.y = ground + TPS.clearance;
    }
    camera.position.copy(camTarget);
    camera.lookAt(focus);

    // Zone animation hook (M6: the gate flicker) and the scanner tick.
    if (zoneGroup && zoneGroup.userData && zoneGroup.userData.tick) {
      zoneGroup.userData.tick(t, dt);
    }
    // M12e: NPC idle animation and proximity prompt.
    if (npc) npc.update(t, dt, player);
    if (tickFn) tickFn(t, dt);
  }

  // Optional per-frame hook, used by the scanner (M6). Set once.
  let tickFn = null;
  function setTick(fn) { tickFn = fn; }

  // Debug and test helpers: aim the camera and move the player.
  // In TPS these move the ASTRONAUT; the camera follows behind it.
  // setLook sets the orbit yaw/pitch (snapped, no lerp wait).
  function setLook(y, p) {
    yaw = y;
    targetYaw = y;
    pitch = Math.max(TPS.pitchMin, Math.min(TPS.pitchMax, p));
    targetPitch = pitch;
  }
  // Face the camera at a target point from the astronaut's position.
  function lookAtPoint(tx, tz, ty) {
    const dx = tx - player.x;
    const dz = tz - player.z;
    const dy = (ty === undefined ? 0 : ty) - (player.y + TPS.focusH);
    const horiz = Math.sqrt(dx * dx + dz * dz) || 1;
    const y = Math.atan2(-dx, -dz);
    // M15-C: aim the pitch so the target sits near the centre of the
    // frame. The camera sits TPS.dist BEHIND the player, so the
    // camera-to-target horizontal distance is horiz + cos(pitch) *
    // dist, not minus: the old formula subtracted it, collapsed to
    // the 1 m clamp for any target closer than the camera distance,
    // and drove pitch to the 1.0 rad max, which cropped tall close
    // subjects (WISP's head) off the top of the frame. Solve
    // p = atan2(sin(p)*D - dy, horiz + cos(p)*D) by fixed-point
    // iteration; it converges in a few steps, and the result stays
    // well under the 0.6 rad scan-aim lock for close targets.
    let p = pitch;
    for (let i = 0; i < 8; i++) {
      p = Math.atan2(Math.sin(p) * TPS.dist - dy, horiz + Math.cos(p) * TPS.dist);
    }
    setLook(y, Math.max(TPS.pitchMin, Math.min(TPS.pitchMax, p)));
    snapCamera();
  }
  function teleport(x, z) {
    player.x = x;
    player.z = z;
    if (terrain) player.y = groundUnderFeet(x, z, facing);
    else player.y = 0;
    velocity.x = 0;
    velocity.z = 0;
    astronaut.position.set(player.x, player.y, player.z);
    snapCamera();
    snapTilt(); // M15-A: no lerp lag across a position jump
  }

  // TPS accessors for the scanner (M6/M8) and the test scripts.
  // The scanner measures distances from the ASTRONAUT, not the camera:
  // in TPS the camera sits 5.5m behind the player, so camera-based
  // distances would be wrong and orbiting the camera would drain a
  // scan in progress. Chest height keeps distances close to the old
  // eye-level numbers.
  function getPlayerPos() {
    playerChest.set(player.x, player.y + 1.2, player.z);
    return playerChest;
  }
  function getPlayerFeet() {
    return player;
  }
  function pulseArm() { astroApi.raiseArm(0.9); }
  function setScannerActive(v) { astroApi.setScanning(v); }
  function isScannerActive() { return astroApi.isScanning(); }
  function getEmitterPos() {
    return astroApi.getEmitterWorldPos(new THREE.Vector3());
  }
  function getYaw() { return yaw; }
  function getPitch() { return pitch; }
  function getFacing() { return facing; }
  function getSpeed() { return speedNow; }
  function getAstronaut() { return astronaut; }

  function onResize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setSensitivity(v) { sensitivity = v; }

  // Ground height at a point, or null while on a placeholder planet.
  // Returns the VISIBLE surface height (plaza disc top included).
  function getGroundHeight(x, z) {
    return terrain ? (terrain.groundHeight || terrain.heightAt)(x, z) : null;
  }

  // M3 landing hook, extended by M4/M5: Nexus Prime, Donutopia and
  // Hollowveil all get real terrain and zone content; the placeholder
  // world only remains for a planet with no terrain config.
  const PLANET_SKIES = {
    nexus: { bg: 0x06131c, sun: 0xfff2dd, amb: 0x606060, sunI: 1.25, hemiI: 0.7 },
    donut: { bg: 0x33152b, sun: 0xffd9ec, amb: 0x604050, sunI: 1.1, hemiI: 0.5 },
    hollow: { bg: 0x0d0819, sun: 0xc9b8f5, amb: 0x2a2140, sunI: 0.9, hemiI: 0.35 },
    toon: { bg: 0x14324a, sun: 0xfff2cc, amb: 0x606050, sunI: 1.2, hemiI: 0.6 },
    letter: { bg: 0x1c2438, sun: 0xffe9b0, amb: 0x505060, sunI: 1.15, hemiI: 0.55 },
  };
  // M15-A: sun direction per planet for the shadow-casting sunLight
  // (follows the player at 80 units along this direction). Nexus high
  // noon, Donutopia lower for long shadows, Hollowveil low, Toonworld
  // and Letterverse high. PLANET_SKIES above is untouched.
  const PLANET_SUN_DIR = {
    nexus: new THREE.Vector3(0.6, 0.7, 0.35).normalize(),
    donut: new THREE.Vector3(0.75, 0.45, 0.3).normalize(),
    hollow: new THREE.Vector3(0.5, 0.35, 0.6).normalize(),
    toon: new THREE.Vector3(0.6, 0.8, 0.3).normalize(),
    letter: new THREE.Vector3(0.65, 0.7, 0.35).normalize(),
  };
  // M15-A: per-scene foot light colour + intensity (Hollowveil is
  // brightest because its sun is the dimmest, 0.9).
  const FOOT_LIGHTS = {
    nexus: { color: 0x55d9e8, intensity: 0.55 },
    donut: { color: 0xff9ecb, intensity: 0.6 },
    hollow: { color: 0x7be495, intensity: 0.7 },
    toon: { color: 0xffb020, intensity: 0.5 },
    letter: { color: 0xd9a441, intensity: 0.5 },
  };
  let activePlanetId = 'nexus';
  // Hollowveil: thick teal fog, but near/far kept so the tower and
  // the glow plants stay visible from the spawn.
  const ZONE_FOG = {
    nexus: {
      central: { color: 0x0a1826, near: 45, far: 230 },
      holo: { color: 0x0a1f1a, near: 40, far: 200 },
    },
    donut: {
      harbor: { color: 0x2a0f22, near: 50, far: 260 },
      sprinkle: { color: 0x33182a, near: 55, far: 280 },
    },
    hollow: {
      spire: { color: 0x120e1e, near: 28, far: 150 },
      glowfen: { color: 0x0e1a16, near: 30, far: 170 },
    },
    toon: {
      village: { color: 0x14324a, near: 50, far: 260 },
      riverside: { color: 0x14324a, near: 55, far: 280 },
    },
    letter: {
      alpha: { color: 0x182238, near: 50, far: 260 },
      glyph: { color: 0x1a2033, near: 55, far: 280 },
    },
  };
  const ZONE_BUILDERS = {
    nexus: buildNexusZone,
    donut: buildDonutZone,
    hollow: buildHollowZone,
    toon: buildToonZone,
    letter: buildLetterZone,
  };
  function landOn(planetId, zoneId) {
    const data = PLANET_DATA[planetId] || PLANET_DATA.nexus;
    const zone = getZone(planetId, zoneId) || data.zones[0];
    const sky = PLANET_SKIES[planetId] || PLANET_SKIES.nexus;
    scene.background.setHex(sky.bg);
    sunLight.color.setHex(sky.sun);
    sunLight.intensity = sky.sunI;
    ambientLight.color.setHex(sky.amb);
    hemiLight.intensity = sky.hemiI;
    // M15-A: the planet sun casts real shadows (1024 map, 45-unit
    // ortho frustum around the player, bias + normalBias against acne
    // on the terrain). Foot light colour + intensity per planet.
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 45;
    sunLight.shadow.camera.bottom = -45;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 200;
    sunLight.shadow.bias = -0.0008;
    sunLight.shadow.normalBias = 0.02;
    const fl = FOOT_LIGHTS[planetId] || FOOT_LIGHTS.nexus;
    footLight.color.setHex(fl.color);
    footLight.intensity = fl.intensity;
    activePlanetId = planetId;
    moveForward = moveBackward = moveLeft = moveRight = false;

    const builder = ZONE_BUILDERS[planetId];
    if (builder) {
      const t = ensureTerrain(planetId);
      terrain = t;
      // Show only the active planet's ground.
      for (const id of Object.keys(terrains)) terrains[id].group.visible = (id === planetId);
      clearZone();
      zoneGroup = builder(zone.id, t);
      scene.add(zoneGroup);
      activeZoneId = zone.id;
      // M15-A: zone props cast and receive shadows (MeshStandardMaterial
      // only, never transparent, so glow / glass never throws a blob).
      zoneGroup.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.some((m) => m.isMeshStandardMaterial) && !mats.some((m) => m.transparent)) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      // M12e: place the zone NPC, if this zone has one.
      if (npc) npc.setZone(planetId, zone.id, (x, z) => (t.groundHeight || t.heightAt)(x, z), scene);
      // Hide the placeholder ball, lift the black hole into the sky.
      planet.visible = false;
      blackHole.position.set(0, 80, -220);
      blackHole.scale.setScalar(6);
      bhDisk.visible = true;
      const fog = (ZONE_FOG[planetId] || {})[zone.id] || ZONE_FOG.nexus.central;
      scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
      // M10 TPS: the astronaut stands at the spawn, the camera snaps
      // in behind it. Suit accent recolors per planet.
      player.set(zone.spawn.x, 0, zone.spawn.z);
      player.y = groundUnderFeet(zone.spawn.x, zone.spawn.z, zone.spawn.yaw + Math.PI);
      astronaut.position.copy(player);
      astronaut.visible = true;
      astroApi.setAccent(ACCENTS[planetId] || ACCENTS.nexus);
      facing = zone.spawn.yaw + Math.PI; // suit faces away from camera
      astronaut.rotation.y = facing;
      velocity.x = 0;
      velocity.z = 0;
      speedNow = 0;
      yaw = zone.spawn.yaw;
      targetYaw = yaw;
      pitch = TPS.pitch;
      targetPitch = TPS.pitch;
      snapCamera();
      snapTilt(); // M15-A: suit starts at the spawn slope, not lerped in
    } else {
      clearZone();
      if (npc) npc.setZone(planetId, zone.id, () => 0, scene);
      for (const id of Object.keys(terrains)) terrains[id].group.visible = false;
      terrain = null;
      planet.visible = true;
      planet.material.color.setHex(data.colorHex);
      blackHole.position.set(0, 0, 0);
      blackHole.scale.setScalar(1);
      bhDisk.visible = false;
      scene.fog = null;
      astronaut.visible = false;
      player.set(zone.spawn.x, 0, zone.spawn.z);
      yaw = zone.spawn.yaw;
      targetYaw = yaw;
      pitch = TPS.pitch;
      targetPitch = TPS.pitch;
      snapCamera();
    }
    return { planet: data, zone };
  }

  return { scene, camera, update, onResize, setSensitivity, landOn, getGroundHeight, setTick, setNpc, setLook, lookAtPoint, teleport, getPlayerPos, getPlayerFeet, pulseArm, setScannerActive, isScannerActive, getEmitterPos, getYaw, getPitch, getFacing, getSpeed, getAstronaut };
}
