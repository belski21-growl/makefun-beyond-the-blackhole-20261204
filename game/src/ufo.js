// ufo.js - UFO flyover event during flight (M9).
// A classic flying saucer (flat metallic disc, glowing dome, ring of
// blinking lights, green beam sweeping below) crosses the sky ahead of
// the ship. First pass ~20s after entering flight, then every ~60s.
// Visual reference: NMS Boundary Herald saucer (disc + glow, The Cursed
// expedition) and the classic abduction-beam saucer trope (bright beam
// sweeping down from a hovering disc). BBH palette: silver hull, cyan
// dome, green beam to match the FIRST GATE beam on Hollowveil.
// Deterministic: every pass takes its direction, altitude and lateral
// range from mulberry32 seeded by the pass index. No unseeded
// Math.random anywhere, so the same flight always sees the same sky.

import { mulberry32 } from './menu.js';

const EVENTS_KEY = 'bbh-events';
const FIRST_SPAWN = 20; // seconds of flight time before the first pass
const RESPAWN_GAP = 60; // seconds of flight time between passes
const PASS_MIN = 11; // pass duration range, seconds
const PASS_MAX = 13;

function loadEvents() {
  try {
    const v = JSON.parse(localStorage.getItem(EVENTS_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}

function saveEvents(list) {
  try { localStorage.setItem(EVENTS_KEY, JSON.stringify(list.slice(0, 20))); } catch (e) { /* storage unavailable */ }
}

export function createUfo(scene, hooks) {
  const toastsEl = hooks.toasts;
  const hudUfoEl = hooks.hudUfo;
  const logEventsEl = hooks.logEvents;

  // --- Mesh: saucer + dome + rim lights + beam ---
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.9, roughness: 0.28 });
  const hullDarkMat = new THREE.MeshStandardMaterial({ color: 0x5a6672, metalness: 0.85, roughness: 0.4 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(6.5, 32, 16), hullMat);
  disc.scale.set(1, 0.3, 1);
  group.add(disc);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 12), hullDarkMat);
  belly.scale.set(1, 0.35, 1);
  belly.position.y = -1.1;
  group.add(belly);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(6.5, 0.45, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0x8a97a3, metalness: 0.9, roughness: 0.3, emissive: 0x223344, emissiveIntensity: 0.5 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.2;
  group.add(rim);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x9fe8f2, emissive: 0x55d9e8, emissiveIntensity: 0.9,
      transparent: true, opacity: 0.75, metalness: 0.1, roughness: 0.1,
    })
  );
  dome.position.y = 0.7;
  group.add(dome);
  // Tiny red beacon on top of the dome.
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5040 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), beaconMat);
  beacon.position.y = 3.7;
  group.add(beacon);

  // Ring of blinking lights around the rim: cyan, gold, green.
  const lightColors = [0x55d9e8, 0xffc857, 0x7be495];
  const rimLights = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const base = new THREE.Color(lightColors[i % 3]);
    const mat = new THREE.MeshBasicMaterial({ color: base.clone() });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), mat);
    lamp.position.set(Math.cos(a) * 6.2, -0.4, Math.sin(a) * 6.2);
    group.add(lamp);
    rimLights.push({ mat, base, phase: i * 0.9 });
  }

  // Beam: two nested cones sweeping below the craft, green like the
  // FIRST GATE beam. Additive so it reads against the dark sky.
  const beamGroup = new THREE.Group();
  beamGroup.position.y = -1.5;
  group.add(beamGroup);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x7be495, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 7, 42, 24, 1, true), beamMat);
  beam.position.y = -21;
  beamGroup.add(beam);
  const beamCoreMat = new THREE.MeshBasicMaterial({
    color: 0xc8ffd9, transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 3.2, 42, 16, 1, true), beamCoreMat);
  beamCore.position.y = -21;
  beamGroup.add(beamCore);
  const beamLight = new THREE.PointLight(0x7be495, 1.4, 70);
  beamLight.position.y = -6;
  group.add(beamLight);

  group.scale.setScalar(1.15);

  // --- State ---
  let flightTime = 0; // seconds spent in the flight view
  let nextSpawn = FIRST_SPAWN;
  let passes = 0;
  let active = null; // { t, dur, dir, alt, lat, fwd }
  let events = loadEvents();

  function toast(text, kind) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'scan-toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    toastsEl.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  function renderEvents() {
    if (!logEventsEl) return;
    if (!events.length) {
      logEventsEl.innerHTML = '<span class="log-empty-line">No events yet. Something may cross the sky while you fly.</span>';
      return;
    }
    logEventsEl.innerHTML = events.slice().sort((a, b) => b.time - a.time).map((e) =>
      '<div class="log-entry special">' +
      '<div class="log-name">' + e.name + '</div>' +
      '<div class="log-meta">DEEP SPACE . ' + e.cat + ' . ' + new Date(e.time).toLocaleTimeString() + '</div>' +
      '<div class="log-desc">' + e.desc + '</div></div>'
    ).join('');
  }

  function recordEvent() {
    // M14-A: reload the shared list first, so NPC talk/trade events
    // written since boot are not wiped by this UFO pass.
    events = loadEvents();
    events.push({
      id: 'event-ufo-' + passes,
      name: 'Unidentified Craft',
      cat: 'EVENT',
      desc: 'A disc-shaped craft crossed the sky ahead of the ship, sweeping a green beam below it. It did not answer hails.',
      time: Date.now(),
    });
    saveEvents(events);
    renderEvents();
  }

  function startPass() {
    const rand = mulberry32(9000 + passes);
    const dir = rand() < 0.5 ? -1 : 1;
    active = {
      t: 0,
      dur: PASS_MIN + rand() * (PASS_MAX - PASS_MIN),
      dir,
      alt: 16 + rand() * 10,
      lat: 60 + rand() * 20,
      phase: rand() * Math.PI * 2,
    };
    passes += 1;
    group.visible = true;
    toast('Unidentified craft crossing the sky', 'gold');
    if (hudUfoEl) {
      hudUfoEl.textContent = 'EVENT: Unidentified craft crossing the sky';
      hudUfoEl.style.display = 'block';
    }
    recordEvent();
  }

  function endPass() {
    active = null;
    group.visible = false;
    if (hudUfoEl) hudUfoEl.style.display = 'none';
    toast('The craft vanishes into the dark.', '');
  }

  function spawnNow() {
    // Debug handle: force a pass immediately (restart if one is active).
    if (active) endPass();
    nextSpawn = flightTime + RESPAWN_GAP;
    startPass();
  }

  function update(t, dt) {
    flightTime += dt;
    if (!active && flightTime >= nextSpawn) {
      nextSpawn = flightTime + RESPAWN_GAP;
      startPass();
    }
    if (!active) return;
    active.t += dt;
    const k = Math.min(1, active.t / active.dur);
    const ship = hooks.getShip();
    const yaw = hooks.getYaw();
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    // Cross laterally in front of the ship: from one side to the other.
    const lat = (active.dir < 0 ? -active.lat : active.lat) * (1 - 2 * k);
    const bob = Math.sin(t * 1.4 + active.phase) * 1.6;
    group.position.set(
      ship.position.x + fwdX * 85 + rightX * lat,
      ship.position.y + active.alt + bob,
      ship.position.z + fwdZ * 85 + rightZ * lat
    );
    // Bank slightly into the direction of travel, dome always up.
    group.rotation.set(0, yaw + (active.dir > 0 ? 0.5 : -0.5), active.dir * 0.12);
    // Beam sweeps slowly below the craft.
    beamGroup.rotation.z = 0.32 * Math.sin(t * 0.6 + active.phase);
    beamGroup.rotation.x = 0.2 * Math.sin(t * 0.43 + active.phase * 1.7);
    beamMat.opacity = 0.18 + 0.08 * Math.sin(t * 2.2);
    beamCoreMat.opacity = 0.28 + 0.12 * Math.sin(t * 2.2 + 1);
    // Rim lights blink in sequence around the disc.
    for (const l of rimLights) {
      const b = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 + l.phase));
      l.mat.color.copy(l.base).multiplyScalar(b);
    }
    beaconMat.color.setHex(Math.sin(t * 8) > 0 ? 0xff5040 : 0x551008);
    beamLight.intensity = 1.2 + 0.5 * Math.sin(t * 2.2);
    if (k >= 1) endPass();
  }

  renderEvents();

  return {
    update, spawnNow,
    getStatus: () => ({
      active: !!active,
      passes,
      flightTime: +flightTime.toFixed(1),
      nextIn: active ? 0 : +Math.max(0, nextSpawn - flightTime).toFixed(1),
    }),
  };
}
