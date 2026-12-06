// flight.js - Space flight in the Blackhole Universe (Part 7).
// Third-person chase camera behind the explorer ship, WASD + Q/E roll +
// Space boost + mouse-drag look. HUD is DOM (see index.html #hud); this
// module updates speed, heading, boost meter, objective and the projected
// planet markers every frame. Soft boundary keeps the ship inside the
// playable region with a warning instead of a hard invisible wall.
// Reuses makeShip / createBlackHoleGroup / makeStars / makeNebula from menu.js.

import { makeShip, createBlackHoleGroup, makeStars, makeNebula, radialTexture, mulberry32 } from './menu.js';
import { createUfo } from './ufo.js';
import { buildPlanetShape } from './planetshapes.js';
import { getBoostMax, getScanRange, getUpgradeSummary } from './upgrades.js';
import { getVisited } from './planetdata.js';

// Planet markers: position, colour, label, description (shared with map stub).
export const PLANETS = [
  { id: 'nexus', name: 'Nexus Prime', color: 0x2fae5f, desc: 'Civilization hub and trading center of the Blackhole Universe. Spaceport, markets and ship upgrades.', status: 'Available', pos: [-70, 14, -210] },
  { id: 'donut', name: 'Donutopia', color: 0xff9ecb, desc: 'A whimsical food world of frosting hills, chocolate rivers and sprinkle valleys.', status: 'Available', pos: [85, -8, -190] },
  { id: 'hollow', name: 'Hollowveil', color: 0x8a6fd6, desc: 'A mysterious abandoned ghost world. Ruined towers, fog and glowing plants hide old signals.', status: 'Locked', pos: [10, 42, -260] },
  // M12b: Toonworld and Letterverse are landable. Positions keep
  // |pos| above 200 so the landing endpoint (0.9 x pos, i.e. 0.1 x
  // |pos| from the planet center) stays outside the radius 17 flight
  // sphere, and keep at least 34 units from every other planet.
  { id: 'toon', name: 'Toonworld', color: 0xffb020, desc: 'A playful cartoon world of mushroom villages, round trees and rainbow bridges.', status: 'Available', pos: [-125, 10, -160] },
  { id: 'letter', name: 'Letterverse', color: 0xd9a441, desc: 'A surreal world built from giant letters. A stone A the size of a building watches over fields of carved glyphs.', status: 'Available', pos: [125, 10, -160] },
  { id: 'astra', name: 'Astra Anime', color: 0xff8fb3, desc: 'A future expansion: pagoda spires under falling sakura petals. Landing window not open yet.', status: 'Locked', pos: [-15, 30, -285] },
];

const MAX_SPEED = 60;
const BOOST_SPEED = 125;
const ACCEL = 34;
const BOUNDARY_WARN = 210;
const BOUNDARY_HARD = 260;

export function createFlightView(renderer, hud) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020208);
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 2000);
  camera.position.set(0, 4, 14);

  scene.add(new THREE.AmbientLight(0x445566, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2dd, 1.1);
  sun.position.set(80, 120, 60);
  scene.add(sun);
  const fill = new THREE.PointLight(0x55d9e8, 0.8, 300);
  fill.position.set(-40, 20, -60);
  scene.add(fill);

  // Skybox group: stars, nebulae and the distant galaxy travel with the
  // ship, so the universe never goes empty black no matter how far it flies.
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);
  const stars = makeStars(skyGroup);
  // Richer, more colourful nebula set for the new universe (Orion palette).
  const nebula = makeNebula(skyGroup);
  const extraNeb = [
    { pos: [-160, 60, -320], scale: 320, color: [[0, 'rgba(200,90,180,0.5)'], [1, 'rgba(200,90,180,0)']] },
    { pos: [180, 90, -300], scale: 280, color: [[0, 'rgba(255,128,102,0.45)'], [1, 'rgba(255,128,102,0)']] },
    { pos: [0, -90, -280], scale: 260, color: [[0, 'rgba(85,217,232,0.4)'], [1, 'rgba(85,217,232,0)']] },
    { pos: [-40, 120, -340], scale: 300, color: [[0, 'rgba(118,85,217,0.5)'], [1, 'rgba(118,85,217,0)']] },
  ];
  for (const d of extraNeb) {
    const mat = new THREE.SpriteMaterial({
      map: radialTexture(256, d.color), transparent: true, opacity: 0.32, depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(d.pos[0], d.pos[1], d.pos[2]);
    spr.scale.set(d.scale, d.scale * 0.7, 1);
    skyGroup.add(spr);
  }
  // Distant spiral galaxy: flat glowing disc with a bright core.
  const gal = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(256, [[0, 'rgba(255,255,240,0.9)'], [0.25, 'rgba(180,200,255,0.5)'], [0.6, 'rgba(118,85,217,0.25)'], [1, 'rgba(118,85,217,0)']]),
    transparent: true, opacity: 0.7, depthWrite: false,
  }));
  gal.position.set(-190, 110, -420);
  gal.scale.set(150, 55, 1);
  skyGroup.add(gal);

  // The old black hole, now far behind in the distance.
  const hole = createBlackHoleGroup();
  hole.group.position.set(0, 30, 420);
  hole.group.scale.set(0.9, 0.9, 0.9);
  scene.add(hole.group);

  // Distant planets as markers. Names + distances come from the DOM
  // markers (projected each frame in updateHud), so no 3D text sprites:
  // sprite labels and DOM markers used to print the name twice, on top
  // of each other.
  const planetMeshes = [];
  for (const p of PLANETS) {
    // M12-shapes: sphere plus moodboard features from planetshapes.js;
    // Donutopia is a torus, not a sphere. Positions, radii and the
    // landing endpoint (0.9 x pos) are unchanged, and the group origin
    // stays the planet center, so markers and landing still work.
    const group = buildPlanetShape(p);
    group.position.set(p.pos[0], p.pos[1], p.pos[2]);
    group.lookAt(0, 0, 0);
    scene.add(group);
    planetMeshes.push({ def: p, mesh: group });
  }

  // The player's ship, reused from the menu builder.
  const ship = makeShip();
  scene.add(ship);
  const shipLight = new THREE.PointLight(0x88bbff, 1.2, 40);
  scene.add(shipLight);
  const engineGlows = [];
  ship.traverse((o) => { if (o.userData.isEngineGlow) engineGlows.push(o); });

  // M9: UFO flyover event. The saucer lives in the flight scene and
  // crosses the sky ahead of the ship on its own timer; it never touches
  // flight controls or the HUD update below.
  const ufo = createUfo(scene, {
    getShip: () => ship,
    getYaw: () => yaw,
    toasts: document.getElementById('scanToasts'),
    hudUfo: document.getElementById('hudUfo'),
    logEvents: document.getElementById('logEvents'),
  });
  const STREAKS = 90;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(STREAKS * 6);
  const sRand = mulberry32(99);
  const sData = [];
  for (let i = 0; i < STREAKS; i++) {
    sData.push({ x: (sRand() - 0.5) * 60, y: (sRand() - 0.5) * 40, z: -20 - sRand() * 120 });
  }
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const streaks = new THREE.LineSegments(sGeo, new THREE.LineBasicMaterial({
    color: 0xaadfff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  // Child of the ship, so streaks stay aligned with the flight direction.
  ship.add(streaks);

  // Flight state.
  let yaw = 0;            // ship heading
  let pitch = 0;          // ship pitch (gentle, from drag)
  let roll = 0;
  let viewYaw = 0;        // camera look offset from ship heading
  let viewPitch = 0;
  let speed = 0;
  let boost = getBoostMax(); // boost meter 0 to the upgraded maximum
  let boosting = false;
  let sensitivity = 1;
  let enabled = false;    // true only while the player has control
  let mapOpen = false;
  let hintShown = false;
  let lastTarget = ''; // M12-hud: cached side-panel text, DOM written only on change
  let lastShip = '';
  const keys = {};
  let dragging = false, lastX = 0, lastY = 0;

  const el = renderer.domElement;
  el.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!dragging || !enabled || mapOpen) return;
    viewYaw -= (e.clientX - lastX) * 0.0032 * sensitivity;
    viewPitch -= (e.clientY - lastY) * 0.0032 * sensitivity;
    viewPitch = Math.max(-0.7, Math.min(0.7, viewPitch));
    viewYaw = Math.max(-1.1, Math.min(1.1, viewYaw));
    lastX = e.clientX; lastY = e.clientY;
  });
  document.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    // Space is boost, not a button press: stop a focused menu button
    // from re-firing its click while flying.
    if (e.code === 'Space') e.preventDefault();
  });
  document.addEventListener('keyup', (e) => { keys[e.code] = false; });

  function setSensitivity(v) { sensitivity = v; }
  function setEnabled(v) {
    enabled = v;
    if (v && !hintShown) {
      hintShown = true;
      hud.hint.classList.remove('hidden');
      setTimeout(() => hud.hint.classList.add('hidden'), 9000);
    }
  }
  function setMapOpen(v) { mapOpen = v; }
  function isBoosting() { return boosting; }

  // Place the ship at a start pose (used by the cinematic handoff).
  function resetPose(pos, heading) {
    ship.position.set(pos.x, pos.y, pos.z);
    yaw = heading; pitch = 0; roll = 0; viewYaw = 0; viewPitch = 0;
    speed = 12;
  }

  const tmpV = new THREE.Vector3();
  const tmpP = new THREE.Vector3();

  function update(t, dt) {
    // Idle drift even before control is handed over (cinematic emergence).
    const active = enabled && !mapOpen;
    if (active) {
      if (keys['KeyA']) yaw += dt * 1.15;
      if (keys['KeyD']) yaw -= dt * 1.15;
      if (keys['KeyQ']) roll += dt * 1.4;
      if (keys['KeyE']) roll -= dt * 1.4;
      roll *= Math.pow(0.12, dt); // roll springs back toward level
      roll = Math.max(-0.9, Math.min(0.9, roll));
      // Mouse drag steers pitch a little and eases the ship toward the view.
      pitch += (viewPitch * 0.5 - pitch) * Math.min(1, dt * 2);
      yaw += viewYaw * dt * 0.25;
      viewYaw *= Math.pow(0.05, dt);

      const wantBoost = keys['Space'] && boost > 1 && speed > 4;
      boosting = wantBoost;
      const maxSpd = wantBoost ? BOOST_SPEED : MAX_SPEED;
      if (keys['KeyW']) speed += ACCEL * (wantBoost ? 1.9 : 1) * dt;
      else if (keys['KeyS']) speed -= ACCEL * 1.2 * dt;
      else speed -= speed * 0.35 * dt; // gentle drag when no throttle
      speed = Math.max(0, Math.min(maxSpd, speed));
      if (wantBoost) boost = Math.max(0, boost - 34 * dt);
      else boost = Math.min(getBoostMax(), boost + 16 * dt);
    } else {
      boosting = false;
      speed = Math.max(8, speed - speed * 0.2 * dt);
      boost = Math.min(getBoostMax(), boost + 10 * dt);
    }

    // Move along the ship forward vector.
    const fwd = tmpV.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    ship.position.addScaledVector(fwd, speed * dt);

    // Soft boundary: warn past 210, gently push back past 260.
    const dist = Math.hypot(ship.position.x, ship.position.z);
    if (dist > BOUNDARY_HARD) {
      const back = tmpP.set(-ship.position.x, 0, -ship.position.z).normalize();
      ship.position.addScaledVector(back, (dist - BOUNDARY_HARD) * 0.9 * dt * 10);
      speed = Math.min(speed, 30);
    }

    // Ship orientation and engine feedback.
    ship.rotation.order = 'YXZ';
    ship.rotation.y = yaw;
    ship.rotation.x = pitch;
    ship.rotation.z = roll;
    const glowScale = (boosting ? 2.6 : 1.3) + Math.sin(t * 6) * 0.25 + speed / MAX_SPEED * 0.5;
    for (const g of engineGlows) g.scale.set(glowScale, glowScale, 1);
    shipLight.position.copy(ship.position).add(new THREE.Vector3(4, 3, 8));
    fill.position.copy(ship.position).add(new THREE.Vector3(-30, 15, -40));

    // M12-flight (NACRE framing): camera pulled back to 20 (22 on boost)
    // with a narrower 44 deg FOV, so the ship reads small at centre-left
    // (lookAt offset +3 to ship's right) while a planet looms large as
    // the ship closes in. Planet radii raised 11/9 to 17/15 for the same
    // reason; landing end point stays outside every sphere (gap 5+ u).
    const camYaw = yaw + viewYaw;
    const camPitch = 0.22 + viewPitch * 0.6;
    const camDist = boosting ? 22 : 20;
    const back = new THREE.Vector3(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
    camera.position.copy(ship.position).addScaledVector(back, camDist);
    camera.position.y += 1.2;
    camera.lookAt(ship.position.x - Math.sin(yaw) * 6 + Math.cos(yaw) * 3.0, ship.position.y + 1 + Math.sin(pitch) * 6, ship.position.z - Math.cos(yaw) * 6 - Math.sin(yaw) * 3.0);
    camera.rotation.z += roll * 0.35;
    const targetFov = boosting ? 54 : 44;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }

    // Speed streaks stretch and brighten with speed.
    const streakAmt = Math.max(0, (speed - 25) / (BOOST_SPEED - 25));
    streaks.material.opacity = streakAmt * 0.7;
    for (let i = 0; i < STREAKS; i++) {
      const s = sData[i];
      s.z += speed * dt * 1.6;
      if (s.z > 8) { s.z = -140; s.x = (Math.random() - 0.5) * 60; s.y = (Math.random() - 0.5) * 40; }
      const len = 1 + streakAmt * 7;
      sPos[i * 6] = s.x;
      sPos[i * 6 + 1] = s.y;
      sPos[i * 6 + 2] = s.z;
      sPos[i * 6 + 3] = s.x;
      sPos[i * 6 + 4] = s.y;
      sPos[i * 6 + 5] = s.z + len;
    }
    sGeo.attributes.position.needsUpdate = true;

    hole.update(t, dt, 1);
    stars.rotation.y = t * 0.001;
    skyGroup.position.copy(ship.position);

    ufo.update(t, dt);
    updateHud(dist);
  }

  function updateHud(dist) {
    if (!hud.root) return;
    const kmh = Math.round(speed * 3.6);
    hud.speed.textContent = String(kmh);
    const pct = Math.round(speed / BOOST_SPEED * 100);
    hud.speedBar.style.width = pct + '%';
    hud.boostBar.style.width = Math.round(boost / getBoostMax() * 100) + '%';
    hud.boostBar.classList.toggle('low', boost < 25);
    hud.boostState.textContent = boosting ? 'BOOSTING' : (boost < 25 ? 'RECHARGING' : 'READY');
    let heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
    hud.heading.textContent = String(Math.round(heading)).padStart(3, '0') + ' deg';
    hud.warn.classList.toggle('hidden', dist <= BOUNDARY_WARN);
    // Projected planet markers.
    const dists = [];
    for (let i = 0; i < planetMeshes.length; i++) {
      const m = planetMeshes[i];
      const marker = hud.markers[i];
      if (!marker) continue;
      tmpP.copy(m.mesh.position).project(camera);
      const behind = tmpP.z > 1;
      const d = Math.round(m.mesh.position.distanceTo(ship.position));
      dists.push({ def: m.def, d });
      if (behind) { marker.el.style.display = 'none'; continue; }
      marker.el.style.display = 'block';
      marker.el.style.left = ((tmpP.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      // M7: stagger each marker vertically so the three planet labels
      // do not pile on top of each other when the planets cluster.
      marker.el.style.top = ((-tmpP.y * 0.5 + 0.5) * window.innerHeight + (i - 1) * 26) + 'px';
      marker.dist.textContent = d + ' u';
    }
    // M12-hud: slim side panels, written only when the text changes.
    // Nearest target (real distance, live) + ship systems (real
    // upgraded values + landed count). No fake vitals: oxygen and
    // energy only change on foot, so they stay out of the flight HUD.
    if (dists.length >= 2) {
      const sorted = dists.slice().sort((a, b) => a.d - b.d);
      const near = sorted[0], next = sorted[1];
      const targetText = near.def.name + '|' + near.def.status + '|' + near.d + '|' + next.def.name + '|' + next.d;
      if (targetText !== lastTarget) {
        lastTarget = targetText;
        if (hud.targetName) {
          hud.targetName.textContent = near.def.name;
          hud.targetStatus.textContent = near.def.status;
          hud.targetDist.textContent = near.d + ' u';
          hud.targetNext.textContent = next.def.name + ' . ' + next.d + ' u';
        }
      }
    }
    const shipText = getBoostMax() + '|' + getScanRange() + '|' + getVisited().length + '|' + getUpgradeSummary();
    if (shipText !== lastShip) {
      lastShip = shipText;
      if (hud.shipBoost) {
        hud.shipBoost.textContent = String(getBoostMax());
        hud.shipScan.textContent = getScanRange() + ' m';
        hud.shipLanded.textContent = getVisited().length + '/' + planetMeshes.length;
        const upg = getUpgradeSummary();
        hud.shipUpg.textContent = upg ? 'Upgrades: ' + upg : 'No upgrades installed.';
      }
    }
  }

  function onResize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return { scene, camera, update, onResize, setSensitivity, setEnabled, setMapOpen, resetPose, isBoosting, getShip: () => ship, spawnUfo: () => ufo.spawnNow(), getUfoStatus: () => ufo.getStatus(), getBoostMax: () => getBoostMax(), getBoost: () => boost, getSpeed: () => speed };
}
