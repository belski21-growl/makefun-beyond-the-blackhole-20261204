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
  // M16-1: Letterverse moved [125,10,-160] to [155,14,-130] so its
  // gold ball is fully out of frame in the Donutopia approach shot
  // and at spawn (|pos| 202.8, 94.8 u from Donutopia, unchanged
  // landing clearance 3.3 u).
  { id: 'toon', name: 'Toonworld', color: 0xffb020, desc: 'A playful cartoon world of mushroom villages, round trees and rainbow bridges.', status: 'Available', pos: [-125, 10, -160] },
  { id: 'letter', name: 'Letterverse', color: 0xd9a441, desc: 'A surreal world built from giant letters. A stone A the size of a building watches over fields of carved glyphs.', status: 'Available', pos: [155, 14, -130] },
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

  // M17-1: ambient lowered 0.55 to 0.45 so the ship shadow on the
  // donut reads darker against the lit gold rim (lit-vs-shadow
  // contrast rises as ambient+fill fall against a stronger sun).
  scene.add(new THREE.AmbientLight(0x445566, 0.45));
  // M16-1: sun moved up-left-front (-60,130,70) and raised 1.1 to
  // 1.7. From the old (80,120,60) the ship shadow fell down-left
  // onto the dark chocolate segment of the donut; from up-left it
  // falls down and slightly right onto the bright gold lower rim,
  // where a dark ship shape reads. Same direction is used in
  // update() below, where the sun follows the ship.
  // M16-1 ronde 2: arah di atas SALAH buat bayangan di donat.
  // Hitungan: sumbu donat A = normalisasi(origin - donut) kira-kira
  // (-0,41, 0,04, 0,91); cahaya harus datang hampir sepanjang A
  // supaya bayangan kapal jatuh di cincin (jarak in-plane di bidang
  // donat = 37 * tan(acos(|L.A|))). Dengan (-60,130,70), |L.A| cuma
  // 0,59, bayangan melesat 51 u melewati cincin (radius luar 17,35),
  // jadi tidak ada bayangan di donat sama sekali di shot m16b.
  // Arah baru (-57,54,128) sejajar A + naik 0,36: |L.A| 0,95,
  // bayangan jatuh 12,7 u lurus ke bawah dari posisi kapal, yaitu
  // 11,3 u di bawah pusat donat, di atas rim emas bawah, bersih dari
  // glow mesin. Sisi kamera kapal dan muka donat tetap kena cahaya
  // (0,95 dan 0,85), jadi keduanya tetap terang.
  // M17-1: sun raised 1.7 to 2.2 and shadow map 1024 to 2048 so the
  // ship shadow is darker and its silhouette edge crisper; direction
  // (-57,54,128) unchanged from M16-1.
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
  sun.position.set(-57, 54, 128);
  // M15-A: the flight sun casts real shadows (self-shadow on the ship
  // plus the ship shadow on a planet during a close approach). The sun
  // follows the ship each frame in update(), so the shadow frustum
  // stays near the ship.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -55;
  sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  // M17-1: fill lowered 0.55 to 0.45, same reason as the ambient:
  // light that lands in the shadowed area must stay low.
  const fill = new THREE.PointLight(0x55d9e8, 0.45, 300);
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
  // M15-A: planet shapes receive shadows (MeshStandardMaterial only,
  // so emissive / MeshBasicMaterial parts never go black).
  for (const pm of planetMeshes) {
    pm.mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((m) => m.isMeshStandardMaterial)) o.receiveShadow = true;
    });
  }

  // The player's ship, reused from the menu builder.
  const ship = makeShip();
  scene.add(ship);
  // M15-A: the ship casts shadows; skip transparent parts (engine
  // glow sprites, plume) so they do not throw solid blobs.
  ship.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m.transparent)) o.castShadow = true;
  });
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
  // M15-D: right flight panels hide while a big planet disc covers
  // the right edge (spawn framing: Letterverse fills the right edge
  // and would pass behind the panels). They come back once every
  // disc is a clear 24 px away from the panel strip, so they do not
  // flicker at the boundary.
  let panelsHidden = false;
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
    // M17-1: engine glow shrunk so it stops covering the ship shadow
    // on the donut during boost. Boost scale 2.6 to 1.8, cruise 1.3
    // to 1.1, and opacity drops while boosting (0.95 to 0.6) so the
    // additive wash over the shadow area thins out. Only the flight
    // ship is touched: menu has its own ship instance and its own
    // glow loop, and this update() runs in the flight scene only.
    const glowScale = (boosting ? 1.8 : 1.1) + Math.sin(t * 6) * 0.25 + speed / MAX_SPEED * 0.5;
    for (const g of engineGlows) {
      g.scale.set(glowScale, glowScale, 1);
      if (g.material) g.material.opacity = boosting ? 0.6 : 0.9;
    }
    shipLight.position.copy(ship.position).add(new THREE.Vector3(4, 3, 8));
    fill.position.copy(ship.position).add(new THREE.Vector3(-30, 15, -40));
    // M16-1: the sun follows the ship so its shadow frustum stays
    // near the ship (direction (-57,54,128), 150 units out; see the
    // sun setup above for why this direction was chosen).
    tmpP.set(-57, 54, 128).normalize().multiplyScalar(150).add(ship.position);
    sun.position.copy(tmpP);
    sun.target.position.copy(ship.position);
    sun.target.updateMatrixWorld();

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
    // M15-D: hide the right panels while a planet disc overlaps
    // their strip. The disc is the planet sphere (radius 17) plus
    // its features (letter A, glyph cubes), so radius 22. The strip
    // is the two right panels: left edge innerWidth - 198 (right 12
    // + total width 186), y 40..330 with margin around the panels
    // (top 56, bottom ~272). A disc fully past the right screen edge
    // cannot cover the panels, so it is skipped. Hide as soon as a
    // disc reaches 4 px past the strip, show again only when every
    // disc is 24 px clear of it.
    const panelLeft = window.innerWidth - 198;
    const discScale = (window.innerHeight / 2) / Math.tan(camera.fov * Math.PI / 360);
    let worstReach = -Infinity;
    for (let i = 0; i < planetMeshes.length; i++) {
      tmpP.copy(planetMeshes[i].mesh.position).project(camera);
      if (tmpP.z > 1) continue;
      const cx = (tmpP.x * 0.5 + 0.5) * window.innerWidth;
      const cy = (-tmpP.y * 0.5 + 0.5) * window.innerHeight;
      const dist = planetMeshes[i].mesh.position.distanceTo(ship.position);
      const r = (22 / dist) * discScale;
      if (cx - r >= window.innerWidth) continue;
      if (cy + r <= 40 || cy - r >= 330) continue;
      worstReach = Math.max(worstReach, cx + r - panelLeft);
    }
    if (worstReach > 4) panelsHidden = true;
    else if (worstReach < -24) panelsHidden = false;
    hud.root.classList.toggle('panels-hidden', panelsHidden);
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
