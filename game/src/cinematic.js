// cinematic.js - Opening cinematic (Part 6.2), time-based, about 26 seconds.
// Phases run on the menu scene first (departure, pull toward the hole),
// then a procedural vortex tunnel scene, then the flight scene emerges
// into the new universe. Skippable with Esc or a click after 3 seconds.
// No page reload, no network, gameplay input is blocked until handoff.
// Callbacks: onDone() when control is handed to the player.

import { mulberry32, radialTexture } from './menu.js';

const TOTAL = 26; // seconds, inside the 20-35s target
const SKIP_AFTER = 3;

export function createCinematic(menuView, flightView, dom) {
  // Vortex tunnel scene: coloured light rings rushing past the camera.
  const tunnelScene = new THREE.Scene();
  tunnelScene.background = new THREE.Color(0x05010f);
  const tunnelCam = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 400);
  tunnelCam.position.set(0, 0, 0);
  const rings = [];
  const ringColors = [0x55d9e8, 0x7655d9, 0xff8066, 0xffc857, 0xff9ecb, 0x88ffcc];
  const rRand = mulberry32(7);
  for (let i = 0; i < 26; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3 + rRand() * 7, 0.25 + rRand() * 0.5, 8, 48),
      new THREE.MeshBasicMaterial({
        color: ringColors[i % ringColors.length], transparent: true,
        opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    ring.position.set((rRand() - 0.5) * 6, (rRand() - 0.5) * 6, -i * 9 - 6);
    ring.rotation.set(rRand() * Math.PI, rRand() * Math.PI, 0);
    tunnelScene.add(ring);
    rings.push(ring);
  }
  // Streaking particles inside the tunnel.
  const TP = 500;
  const tpGeo = new THREE.BufferGeometry();
  const tpPos = new Float32Array(TP * 3);
  const tpRand = mulberry32(21);
  for (let i = 0; i < TP; i++) {
    tpPos[i * 3] = (tpRand() - 0.5) * 30;
    tpPos[i * 3 + 1] = (tpRand() - 0.5) * 30;
    tpPos[i * 3 + 2] = -tpRand() * 200;
  }
  tpGeo.setAttribute('position', new THREE.BufferAttribute(tpPos, 3));
  const tpPts = new THREE.Points(tpGeo, new THREE.PointsMaterial({
    color: 0xcfe8ff, size: 0.6, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  tunnelScene.add(tpPts);
  tunnelScene.add(new THREE.PointLight(0xaa88ff, 3, 120));

  let running = false;
  let elapsed = 0;
  let phase = -1;
  let onDone = null;
  let skipped = false;
  const ship = menuView.ship;
  const holePos = menuView.holePos;
  const menuCam = menuView.camera;
  const tmpV = new THREE.Vector3();

  // Camera path helpers for the menu-scene phases.
  const camStart = new THREE.Vector3();
  const camEnd = new THREE.Vector3();

  function setText(main, sub) {
    if (main === null) { dom.cineText.classList.add('hidden'); return; }
    dom.cineText.classList.remove('hidden');
    dom.cineMain.textContent = main;
    dom.cineSub.textContent = sub || '';
  }
  function setFlash(v) { dom.flash.style.opacity = String(v); }
  function setShake(v) {
    // Small camera shake via CSS on the canvas wrapper is risky; shake is
    // applied to the camera in update() instead. This only stores magnitude.
    shakeMag = v;
  }
  let shakeMag = 0;

  function enterPhase(p) {
    phase = p;
    if (p === 0) {
      camStart.copy(menuCam.position);
      // End of phase 0: close behind the ship, looking at the hole.
      camEnd.set(ship.position.x + 4, ship.position.y + 2.5, ship.position.z + 12);
      setText(null);
    } else if (p === 1) {
      setText('GRAVITATIONAL PULL DETECTED', 'Ship control failing. Hold on.');
    } else if (p === 2) {
      setText('EVENT HORIZON APPROACHING', 'Light is bending. There is no turning back.');
    } else if (p === 3) {
      setText(null);
      setFlash(0.9);
    } else if (p === 4) {
      setFlash(0);
      setText('UNKNOWN REGION DETECTED.', '');
      flightView.resetPose({ x: 0, y: 2, z: 0 }, 0);
    } else if (p === 5) {
      setText('NEW UNIVERSE DISCOVERED.', 'OPEN GALAXY MAP TO BEGIN EXPLORATION.');
    }
  }

  function start(done) {
    onDone = done;
    running = true;
    elapsed = 0;
    skipped = false;
    phase = -1;
    dom.skipHint.classList.remove('hidden');
    enterPhase(0);
  }

  function skip() {
    if (!running || elapsed < SKIP_AFTER) return;
    skipped = true;
    finish();
  }

  function finish() {
    running = false;
    shakeMag = 0;
    setFlash(0);
    setText(null);
    dom.skipHint.classList.add('hidden');
    flightView.resetPose({ x: 0, y: 2, z: 0 }, 0);
    if (onDone) onDone(skipped);
  }

  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(k) { return k * k * (3 - 2 * k); }

  // Returns { scene, camera } for the current phase, or null when done.
  function update(t, dt) {
    if (!running) return null;
    elapsed += dt;
    const e = elapsed;

    if (e < 4 && phase !== 0) enterPhase(0);
    else if (e >= 4 && e < 10 && phase !== 1) enterPhase(1);
    else if (e >= 10 && e < 15 && phase !== 2) enterPhase(2);
    else if (e >= 15 && e < 20 && phase !== 3) enterPhase(3);
    else if (e >= 20 && e < 23 && phase !== 4) enterPhase(4);
    else if (e >= 23 && phase !== 5) enterPhase(5);
    if (e >= TOTAL) { finish(); return null; }

    if (phase === 0) {
      // Scene 1: camera glides toward the ship, engines light up.
      const k = smooth(Math.min(1, e / 4));
      menuCam.position.set(
        lerp(camStart.x, camEnd.x, k),
        lerp(camStart.y, camEnd.y, k),
        lerp(camStart.z, camEnd.z, k)
      );
      menuCam.lookAt(holePos);
      setShake(0);
      return { scene: menuView.scene, camera: menuCam };
    }

    if (phase === 1 || phase === 2) {
      // Scenes 2-3: ship is pulled toward the hole, shake grows, disk spins faster.
      const pull = phase === 1 ? (e - 4) / 6 : 1;
      const dist = ship.position.distanceTo(holePos);
      const dir = tmpV.copy(holePos).sub(ship.position).normalize();
      const spd = phase === 1 ? 2.2 + pull * 6 : 12;
      ship.position.addScaledVector(dir, spd * dt);
      ship.rotation.y = Math.atan2(-dir.x, -dir.z);
      ship.rotation.z = Math.sin(t * 3) * 0.05 * (1 + pull);
      // Camera chases behind the ship, looking at the hole.
      const behind = new THREE.Vector3().copy(ship.position).addScaledVector(dir, -9);
      behind.y += 2.5;
      menuCam.position.lerp(behind, Math.min(1, dt * 2.5));
      menuCam.lookAt(holePos);
      // Shake, small and controlled.
      const mag = (phase === 1 ? 0.12 + pull * 0.25 : 0.5);
      setShake(mag);
      menuCam.position.x += (Math.random() - 0.5) * mag;
      menuCam.position.y += (Math.random() - 0.5) * mag;
      // Disk brightens and infall accelerates as the ship closes in.
      menuView.hole.update(t, dt, phase === 1 ? 1 + pull * 2 : 6);
      menuView.hole.holeGlow.material.opacity = 0.55 + pull * 0.3;
      if (phase === 2 && dist < 14) {
        // Swallowed: cut to the tunnel with a flash.
        enterPhase(3);
      }
      return { scene: menuView.scene, camera: menuCam };
    }

    if (phase === 3) {
      // Scene 4: inside the vortex, rings rush past the camera.
      setFlash(Math.max(0, 0.9 - (e - 15) * 0.5));
      tunnelCam.position.z -= 0; // camera stays, rings move toward it
      for (const ring of rings) {
        ring.position.z += dt * 55;
        ring.rotation.z += dt * 0.8;
        if (ring.position.z > 6) ring.position.z -= 26 * 9;
      }
      const pos = tpGeo.attributes.position.array;
      for (let i = 0; i < TP; i++) {
        pos[i * 3 + 2] += dt * 60;
        if (pos[i * 3 + 2] > 6) pos[i * 3 + 2] -= 200;
      }
      tpGeo.attributes.position.needsUpdate = true;
      tunnelCam.rotation.z = Math.sin(t * 0.5) * 0.12;
      return { scene: tunnelScene, camera: tunnelCam };
    }

    // Scenes 5-6: emergence in the flight scene, ship stabilises, tutorial text.
    if (phase === 4) {
      const k = smooth(Math.min(1, (e - 20) / 3));
      setFlash(0);
      // Flight view idles forward on its own until handoff.
      flightView.update(t, dt);
      const sc = flightView.camera;
      // Slow pull-back reveal: start close, drift to the normal chase distance.
      const shipPos = flightView.getShip().position;
      sc.position.y = shipPos.y + lerp(0.5, 4, k);
      return { scene: flightView.scene, camera: flightView.camera };
    }
    // Phase 5: hold the flight view, tutorial message on screen.
    flightView.update(t, dt);
    return { scene: flightView.scene, camera: flightView.camera };
  }

  function onResize(w, h) {
    tunnelCam.aspect = w / h;
    tunnelCam.updateProjectionMatrix();
  }

  return { start, skip, update, finish, onResize, isRunning: () => running, get elapsed() { return elapsed; } };
}
