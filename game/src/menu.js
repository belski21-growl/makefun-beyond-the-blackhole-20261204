// menu.js - Cinematic main menu scene for BEYOND THE BLACKHOLE.
// Visual references: Gargantua from Interstellar (thin bright accretion disk
// with a dark shadow, disk light lensed above and below the hole, one side
// brighter from Doppler beaming) and NASA EHT imagery (uneven orange ring
// around a black shadow). Orion Nebula palette (purple, cyan, pink, orange)
// guides the new-universe nebula colours reused by flight.js.
// All textures are procedural canvas gradients, so the menu works fully offline.
// Shared builders (makeShip, createBlackHoleGroup, makeStars, makeNebula)
// are exported so the cinematic and flight modules reuse them instead of
// duplicating the same geometry.

// M13-menu: menu.js imports buildPlanetShape from planetshapes.js,
// which imports mulberry32 back from here. That cycle is safe because
// neither module calls the other at top level: both only use the
// imported name inside functions that run after both modules loaded.
import { buildPlanetShape } from './planetshapes.js';

const HOLE_POS = new THREE.Vector3(0, 13, -55);
const HOLE_R = 6;

// Small deterministic pseudo-random helper so the scene looks the same each load.
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soft radial glow texture, tinted by color stops.
function radialTexture(size, stops) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // M14-D: canvas colors are authored in sRGB; tagging the texture
  // stops three from treating them as linear and washing them out
  // on output (part of why the donut frosting read cream, not pink).
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Accretion disk texture: hot white-blue inner edge, gold middle, orange-red
// outer edge, with streaky swirl noise. RingGeometry UVs map the texture
// radially, so gradient stops are fractions of the outer radius.
function diskTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S / 2);
  g.addColorStop(0.00, 'rgba(0,0,0,0)');
  g.addColorStop(0.30, 'rgba(0,0,0,0)');
  // M14-D: the old inner edge was near-white at full alpha, which
  // additive blending blew out to a flat white core (38 percent pure
  // white in the menu shot) that flooded the ship. The core is now
  // warm gold at 0.9 alpha, the cool blue-white hint dimmed to 0.75,
  // so the disk keeps its heat without clipping.
  g.addColorStop(0.315, 'rgba(255,205,130,0.9)');
  g.addColorStop(0.36, 'rgba(210,225,255,0.75)');
  g.addColorStop(0.43, 'rgba(255,190,90,0.85)');
  g.addColorStop(0.55, 'rgba(255,128,102,0.75)');
  g.addColorStop(0.75, 'rgba(180,60,40,0.45)');
  g.addColorStop(0.92, 'rgba(90,20,30,0.18)');
  g.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const rand = mulberry32(1337);
  for (let i = 0; i < 900; i++) {
    const r = 0.315 + rand() * 0.6;
    const a0 = rand() * Math.PI * 2;
    const a1 = a0 + 0.15 + rand() * 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (S / 2), a0, a1);
    const hot = rand();
    ctx.strokeStyle = hot > 0.7
      ? 'rgba(255,240,200,' + (0.06 + rand() * 0.15) + ')'
      : 'rgba(255,120,60,' + (0.04 + rand() * 0.10) + ')';
    ctx.lineWidth = 0.6 + rand() * 2.2;
    ctx.stroke();
  }
  // M14-D: sRGB tag (same wash-out fix as radialTexture) plus
  // anisotropy, so the disk stays sharp where it is seen at a
  // grazing angle instead of smearing. Kept at 4, not 8: 8 cost a
  // third of the headless SwiftShader frame rate for no visible
  // gain at this viewing angle.
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// A few soft nebula clouds: big radial sprites, low opacity.
function makeNebula(scene, quality) {
  const defs = [
    { pos: [-110, 30, -190], scale: 210, color: [[0, 'rgba(118,85,217,0.55)'], [1, 'rgba(118,85,217,0)']] },
    { pos: [120, -20, -210], scale: 190, color: [[0, 'rgba(85,217,232,0.45)'], [1, 'rgba(85,217,232,0)']] },
    { pos: [40, 70, -230], scale: 170, color: [[0, 'rgba(255,128,102,0.4)'], [1, 'rgba(255,128,102,0)']] },
    { pos: [-60, -60, -170], scale: 150, color: [[0, 'rgba(60,90,200,0.5)'], [1, 'rgba(60,90,200,0)']] },
    { pos: [150, 60, -180], scale: 130, color: [[0, 'rgba(200,90,180,0.35)'], [1, 'rgba(200,90,180,0)']] },
    { pos: [-150, -10, -160], scale: 120, color: [[0, 'rgba(255,200,87,0.3)'], [1, 'rgba(255,200,87,0)']] },
  ];
  const group = new THREE.Group();
  for (const d of defs) {
    const mat = new THREE.SpriteMaterial({
      map: radialTexture(256, d.color),
      transparent: true, opacity: 0.16, depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(d.pos[0], d.pos[1], d.pos[2]);
    spr.scale.set(d.scale, d.scale * 0.7, 1);
    group.add(spr);
  }
  group.userData.fullCount = defs.length;
  scene.add(group);
  return group;
}

// Starfield: two layers, varied color and brightness.
function makeStars(scene) {
  const rand = mulberry32(42);
  const group = new THREE.Group();
  const layers = [
    { count: 2400, size: 1.4, spread: 420 },
    { count: 180, size: 3.0, spread: 380 },
  ];
  for (const layer of layers) {
    const pos = new Float32Array(layer.count * 3);
    const col = new Float32Array(layer.count * 3);
    for (let i = 0; i < layer.count; i++) {
      const r = 130 + rand() * layer.spread;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.6;
      pos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 20;
      const pick = rand();
      let cr, cg, cb;
      if (pick < 0.6) { cr = 1; cg = 1; cb = 1; }
      else if (pick < 0.8) { cr = 0.8; cg = 0.9; cb = 1; }
      else { cr = 1; cg = 0.88; cb = 0.7; }
      const b = 0.45 + rand() * 0.55;
      col[i * 3] = cr * b; col[i * 3 + 1] = cg * b; col[i * 3 + 2] = cb * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: layer.size, vertexColors: true, sizeAttenuation: true,
      transparent: true, opacity: 0.95, depthWrite: false,
    });
    group.add(new THREE.Points(geo, mat));
  }
  scene.add(group);
  return group;
}

// Black hole group: shadow sphere, photon ring, lensed arcs, tilted disk,
// Doppler beaming glow, infall particles, wide warm glow. Positioned at
// HOLE_POS by default; callers may move/scale the group afterwards.
// Returns { group, disk, disk2, photon, arcTop, arcBottom, particles,
//   pGeo, pData, pRand, holeLight, update } so menu and flight can animate it.
function createBlackHoleGroup() {
  const group = new THREE.Group();
  group.position.copy(HOLE_POS);

  const holeLight = new THREE.PointLight(0xff9040, 2.2, 260);
  holeLight.position.set(0, 0, 0);
  group.add(holeLight);

  const shadow = new THREE.Mesh(
    new THREE.SphereGeometry(HOLE_R, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  group.add(shadow);

  const photon = new THREE.Mesh(
    new THREE.TorusGeometry(HOLE_R * 1.06, 0.14, 8, 100),
    new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  group.add(photon);
  const photonHalo = new THREE.Mesh(
    new THREE.TorusGeometry(HOLE_R * 1.12, 0.45, 8, 100),
    new THREE.MeshBasicMaterial({ color: 0xff8030, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  group.add(photonHalo);

  const arcMat = new THREE.MeshBasicMaterial({
    color: 0xffb060, transparent: true, opacity: 0.45,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const arcTop = new THREE.Mesh(new THREE.TorusGeometry(HOLE_R * 1.25, 0.4, 8, 64, Math.PI * 0.8), arcMat);
  arcTop.rotation.z = Math.PI * 0.1;
  arcTop.position.z = 0.5;
  group.add(arcTop);
  const arcBottom = new THREE.Mesh(new THREE.TorusGeometry(HOLE_R * 1.25, 0.4, 8, 64, Math.PI * 0.8), arcMat);
  arcBottom.rotation.z = Math.PI * 1.1;
  arcBottom.position.z = 0.5;
  group.add(arcBottom);

  const diskGroup = new THREE.Group();
  diskGroup.rotation.x = -1.15;
  diskGroup.rotation.y = 0.15;
  group.add(diskGroup);
  const diskTex = diskTexture();
  const disk = new THREE.Mesh(
    new THREE.RingGeometry(8, 26, 96, 1),
    new THREE.MeshBasicMaterial({
      map: diskTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  diskGroup.add(disk);
  const disk2 = new THREE.Mesh(
    new THREE.RingGeometry(10, 34, 96, 1),
    new THREE.MeshBasicMaterial({
      map: diskTex, transparent: true, opacity: 0.3, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  disk2.rotation.z = 0.6;
  diskGroup.add(disk2);
  const beamGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(128, [[0, 'rgba(255,220,150,0.9)'], [0.5, 'rgba(255,150,70,0.35)'], [1, 'rgba(255,120,50,0)']]),
    transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  beamGlow.position.set(-16, 0, 0);
  beamGlow.scale.set(22, 10, 1);
  diskGroup.add(beamGlow);

  const P_COUNT = 350;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(P_COUNT * 3);
  const pData = [];
  const pRand = mulberry32(777);
  for (let i = 0; i < P_COUNT; i++) {
    pData.push({ a: pRand() * Math.PI * 2, r: 8 + pRand() * 18, y: (pRand() - 0.5) * 0.8 });
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xffc890, size: 0.55, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  diskGroup.add(particles);

  const holeGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(256, [[0, 'rgba(255,140,60,0.5)'], [0.5, 'rgba(180,80,40,0.18)'], [1, 'rgba(0,0,0,0)']]),
    transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  holeGlow.position.set(0, 0, 0);
  holeGlow.scale.set(60, 60, 1);
  group.add(holeGlow);

  function update(t, dt, speedMul) {
    const mul = speedMul || 1;
    disk.rotation.z += dt * 0.12 * mul;
    disk2.rotation.z -= dt * 0.05 * mul;
    const pulse = 1 + Math.sin(t * 0.8) * 0.02;
    photon.scale.set(pulse, pulse, 1);
    arcTop.rotation.z = Math.PI * 0.1 + Math.sin(t * 0.25) * 0.02;
    arcBottom.rotation.z = Math.PI * 1.1 - Math.sin(t * 0.25) * 0.02;
    for (let i = 0; i < P_COUNT; i++) {
      const p = pData[i];
      p.a += dt * (2.4 / p.r) * mul;
      p.r -= dt * 0.22 * mul;
      if (p.r < 6.6) { p.r = 26; p.a = pRand() * Math.PI * 2; }
      pPos[i * 3] = Math.cos(p.a) * p.r;
      pPos[i * 3 + 1] = Math.sin(p.a) * p.r;
      pPos[i * 3 + 2] = p.y;
    }
    pGeo.attributes.position.needsUpdate = true;
  }

  return { group, disk, disk2, photon, arcTop, arcBottom, particles, pGeo, pData, pRand, holeLight, holeGlow, update, P_COUNT };
}

// The player's ship, rebuilt M11 from the user's four reference images:
// a slim white/grey fighter (ref 19 strongest), delta wings with dark
// panels, twin engine pods with bright blue glow, dark canopy + round
// dome on top, thin orange accents, "02" marking. Forward is -Z, so the
// rear (what the chase camera sees) shows the twin blue engines.
function makeShip() {
  const ship = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 0.55, roughness: 0.35, flatShading: true, side: THREE.DoubleSide });
  const hullGrey = new THREE.MeshStandardMaterial({ color: 0xb9c0cc, metalness: 0.6, roughness: 0.4, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.6, roughness: 0.45, flatShading: true, side: THREE.DoubleSide });
  const engineMetal = new THREE.MeshStandardMaterial({ color: 0x3a4150, metalness: 0.8, roughness: 0.35, flatShading: true });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, metalness: 0.3, roughness: 0.4, emissive: 0x903a00, emissiveIntensity: 0.5 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x10151c, metalness: 0.3, roughness: 0.12,
    emissive: 0x0a2a33, emissiveIntensity: 0.6,
  });

  // Slim fuselage, flattened vertically so it reads sleek, not fat.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 4.6, 10), hull);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1, 1, 0.82); // flatten world-Y (local Z after the rotation), not length
  body.position.z = -0.2;
  ship.add(body);
  // Sharp pointed nose.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.0, 10), hull);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.5;
  ship.add(nose);
  // Thin orange ring where the nose meets the fuselage.
  const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.045, 8, 20), orange);
  noseRing.position.z = -2.55;
  ship.add(noseRing);
  // Dorsal spine from canopy to tail.
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 2.6), hullGrey);
  spine.position.set(0, 0.42, -0.5);
  ship.add(spine);
  // Dark canopy, long and low like ref 18.
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), glass);
  cockpit.scale.set(0.85, 0.55, 1.7);
  cockpit.position.set(0, 0.5, -1.3);
  ship.add(cockpit);
  // Round dome on top (ref 19 turret) with a cyan rim ring.
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.22, 20), dark);
  dome.position.set(0, 0.55, 0.9);
  ship.add(dome);
  const domeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.05, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x55d9e8 })
  );
  domeRing.rotation.x = Math.PI / 2;
  domeRing.position.set(0, 0.67, 0.9);
  ship.add(domeRing);
  // Orange side stripes along the fuselage.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.2), orange);
    stripe.position.set(side * 0.6, 0.05, -0.4);
    ship.add(stripe);
  }
  // "02" marking on both fuselage sides (canvas texture, offline).
  const markCanvas = document.createElement('canvas');
  markCanvas.width = 128; markCanvas.height = 64;
  const mctx = markCanvas.getContext('2d');
  mctx.clearRect(0, 0, 128, 64);
  mctx.fillStyle = '#22262e';
  mctx.font = 'bold 44px sans-serif';
  mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  mctx.fillText('02', 64, 34);
  const markTex = new THREE.CanvasTexture(markCanvas);
  markTex.colorSpace = THREE.SRGBColorSpace; // M14-D: keep the dark mark dark
  for (const side of [-1, 1]) {
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.42),
      new THREE.MeshBasicMaterial({ map: markTex, transparent: true, side: THREE.DoubleSide })
    );
    mark.position.set(side * 0.56, 0.12, -0.6);
    mark.rotation.y = side * Math.PI / 2;
    ship.add(mark);
  }

  // Delta wings: extruded planform, swept leading edge, dark top panel.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.45, -1.2);
  wingShape.lineTo(3.05, 1.05);
  wingShape.lineTo(3.05, 1.75);
  wingShape.lineTo(0.45, 2.35);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);
  const panelShape = new THREE.Shape();
  panelShape.moveTo(0.7, -0.55);
  panelShape.lineTo(2.7, 0.95);
  panelShape.lineTo(2.7, 1.5);
  panelShape.lineTo(0.7, 1.95);
  panelShape.closePath();
  const panelGeo = new THREE.ExtrudeGeometry(panelShape, { depth: 0.04, bevelEnabled: false });
  panelGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, hull);
    wing.scale.x = side;
    wing.position.y = 0.06;
    ship.add(wing);
    const panel = new THREE.Mesh(panelGeo, dark);
    panel.scale.x = side;
    panel.position.y = 0.08;
    ship.add(panel);
    // Orange wingtip strip.
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.7), orange);
    tip.position.set(side * 3.0, 0, 1.4);
    tip.rotation.y = side * -0.08;
    ship.add(tip);
    const nav = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4444 : 0x44ff88 })
    );
    nav.position.set(side * 3.05, 0.05, 1.4);
    ship.add(nav);
    // Small forward canard near the nose.
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.45), hullGrey);
    canard.position.set(side * 0.85, 0.05, -1.9);
    canard.rotation.y = side * 0.5;
    ship.add(canard);
  }

  // Twin canted tail fins (V shape from behind, like ref 19).
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.9), dark);
    fin.position.set(side * 0.55, 0.6, 2.0);
    fin.rotation.z = side * -0.5;
    fin.rotation.x = 0.25;
    ship.add(fin);
  }
  // Belly keel.
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.9), hullGrey);
  keel.position.set(0, -0.55, 1.8);
  keel.rotation.x = 0.25;
  ship.add(keel);

  // Twin engine pods with bright BLUE glow (refs 19 + 17).
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.7, 12), engineMetal);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 1.05, -0.1, 1.7);
    ship.add(pod);
    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 20), dark);
    intake.position.set(side * 1.05, -0.1, 0.82);
    ship.add(intake);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.5, 12), dark);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 1.05, -0.1, 2.6);
    ship.add(nozzle);
    // Bright engine face, seen head-on from the chase camera.
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 16),
      new THREE.MeshBasicMaterial({ color: 0xa8dcff })
    );
    face.position.set(side * 1.05, -0.1, 2.86);
    ship.add(face);
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.17, 16),
      new THREE.MeshBasicMaterial({ color: 0xe8f6ff })
    );
    core.position.set(side * 1.05, -0.1, 2.88);
    ship.add(core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialTexture(128, [[0, 'rgba(200,235,255,1)'], [0.4, 'rgba(80,180,255,0.8)'], [1, 'rgba(40,100,255,0)']]),
      transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.position.set(side * 1.05, -0.1, 3.1);
    glow.scale.set(1.5, 1.5, 1);
    glow.userData.isEngineGlow = true;
    ship.add(glow);
    // Exhaust plume cone, wide at the nozzle, tapering back.
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.2, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x55aaff, transparent: true, opacity: 0.3,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    plume.geometry.rotateX(Math.PI / 2);
    plume.position.set(side * 1.05, -0.1, 3.4);
    ship.add(plume);
  }
  return ship;
}

export { mulberry32, radialTexture, diskTexture, makeNebula, makeStars, createBlackHoleGroup, makeShip, HOLE_POS, HOLE_R };

export function createMenuScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1200);
  camera.position.set(0, 1.5, 0);

  scene.add(new THREE.AmbientLight(0x334455, 0.7));
  // M14-D: rim up 0.5 to 0.75 so the ship keeps its modeling after
  // the ACES filmic curve darkens mid-tones a touch.
  const rim = new THREE.DirectionalLight(0x88aaff, 0.75);
  rim.position.set(30, 40, 60);
  scene.add(rim);

  const stars = makeStars(scene);
  const nebula = makeNebula(scene);

  const hole = createBlackHoleGroup();
  // M13-menu: the hole is the hero. Closer (HOLE_POS z -55, was -75)
  // and scaled 1.25, so the disk spans about 73 percent of the screen
  // width and the shadow is about 210 px wide at 1280x720. Flight
  // repositions its own hole group, so this only affects the menu;
  // the cinematic reads menuView.holePos, which follows HOLE_POS.
  hole.group.scale.setScalar(1.35);
  scene.add(hole.group);

  // M13-menu: the player ship, caught mid-fall into the hole. Nose
  // (-Z forward) points up at the hole, banked hard, engines burning.
  // It drifts slowly toward the hole on a 60 s in-out cycle with a
  // slow spiral wobble, so it reads as being pulled in, not parked.
  // Path sits high (y 5.0-6.5): the camera looks up at the hole, so
  // a low ship lands behind the START button; up here it stays in the
  // clear band between the title and the buttons, silhouetted on the
  // bright disk just below the shadow.
  const ship = makeShip();
  // Scaled 1.35 so the falling ship reads at menu distance: at
  // z -26 the wingspan is about 220 px on a 1280 px frame.
  ship.scale.setScalar(1.35);
  const shipStart = new THREE.Vector3(2.5, 5.0, -26);
  const shipEnd = new THREE.Vector3(1.0, 6.5, -36);
  ship.position.copy(shipStart);
  ship.rotation.y = 0.11;
  ship.rotation.x = 0.22;
  ship.rotation.z = 0.45;
  scene.add(ship);
  const shipLight = new THREE.PointLight(0x88bbff, 1.0, 30);
  shipLight.position.set(shipStart.x + 2, shipStart.y + 2, shipStart.z + 7);
  scene.add(shipLight);
  const engineGlows = [];
  ship.traverse((o) => { if (o.userData.isEngineGlow) engineGlows.push(o); });

  // M13-menu: the four mission planets, small and far, ringing the
  // hole. buildPlanetShape at 0.12-0.2 of flight size (flight sphere
  // radius 17). No labels, no markers, no text sprites: shape only.
  // Each group lookAt the camera, so its readable +Z face points at
  // the viewer. Colors from planetdata.js PLANET_DATA.
  const planetDefs = [
    // M14-D: donut 0.20 to 0.23 (more pink pixels survive the trip
    // to the screenshot), letter 0.19 to 0.30 and moved closer
    // (z -66 to -60) so the gold A reads instead of a 25 px ball.
    { id: 'donut', color: 0xff9ecb, scale: 0.23, pos: [-40, 4, -64] },
    { id: 'letter', color: 0xd9a441, scale: 0.30, pos: [38, 5, -60] },
    { id: 'hollow', color: 0x8a6fd6, scale: 0.16, pos: [-38, -8, -60] },
    { id: 'astra', color: 0xff8fb3, scale: 0.19, pos: [38, -8, -58] },
  ];
  const planets = [];
  for (const d of planetDefs) {
    const p = buildPlanetShape({ id: d.id, color: d.color });
    p.scale.setScalar(d.scale);
    p.position.set(d.pos[0], d.pos[1], d.pos[2]);
    p.lookAt(camera.position);
    p.userData.baseY = d.pos[1];
    p.userData.phase = d.pos[0] * 0.13;
    // M14-D: the donut frosting (0xff6fa5 in planetshapes.js, which
    // this batch may not touch) reads cream after the white face
    // light and the PNG trip. Deepen it here at the menu level: a
    // saturated pink base plus a pink emissive, so the ring survives
    // as pink, not cream. Only the frosting mesh matches this color.
    if (d.id === 'donut') {
      p.traverse((o) => {
        if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xff6fa5) {
          o.material.color.setHex(0xff5c9d);
          o.material.emissive.setHex(0xe0216b);
          o.material.emissiveIntensity = 0.5;
        }
      });
    }
    // M14-D: the gold A monument (0xd9a441) sits on a gold sphere
    // of the same color, so it melts into the ball. Recolor only
    // the A boxes (legs 15 tall, bar 7.2 wide, apex, all BoxGeometry
    // in gold, none of them the 2.2 glyph cubes) to a dark bronze
    // that silhouettes against the bright sphere. Menu instance
    // only: buildPlanetShape makes fresh materials per call, so
    // flight and the Galaxy Map keep the original gold.
    if (d.id === 'letter') {
      p.traverse((o) => {
        if (!o.isMesh || !o.material || !o.material.color) return;
        if (o.material.color.getHex() !== 0xd9a441) return;
        const gp = o.geometry && o.geometry.parameters;
        if (!gp || gp.width === undefined) return;
        const isCube = gp.width === 2.2 && gp.height === 2.2 && gp.depth === 2.2;
        if (isCube) return;
        o.material.color.setHex(0x8a5a14);
        o.material.emissive.setHex(0x8a5a14);
        o.material.emissiveIntensity = 0.35;
      });
    }
    scene.add(p);
    planets.push(p);
  }
  // M14-D: a soft pink point light parked by the donut, so the
  // frosting is lit pink from its own side instead of only by the
  // white frontal light that washes it toward cream.
  const donutLight = new THREE.PointLight(0xff5c9d, 0.9, 40);
  donutLight.position.set(-34, 8, -50);
  scene.add(donutLight);
  // Soft frontal light so the small planet faces toward the camera
  // read in color instead of going dark against the hole glow.
  // M14-D: 0.7 to 0.85, compensating the ACES darkening on the
  // small planets the same way the rim light does for the ship.
  const faceLight = new THREE.PointLight(0xffffff, 0.85, 220);
  faceLight.position.set(0, 6, -6);
  scene.add(faceLight);

  let quality = 'high';

  function setQuality(q) {
    quality = q;
    nebula.children.forEach((s, i) => { s.visible = q === 'high' || i < 3; });
    hole.pGeo.setDrawRange(0, q === 'high' ? hole.P_COUNT : 150);
  }

  function update(t, dt) {
    camera.position.x = Math.sin(t * 0.05) * 4;
    camera.position.y = 1.5 + Math.sin(t * 0.037) * 1.2;
    camera.lookAt(HOLE_POS);
    hole.update(t, dt, 1);
    stars.rotation.y = t * 0.002;
    // Ship drift: 60 s triangle cycle toward the hole and back, eased,
    // plus a slow spiral wobble around the fall line. Roll stays
    // banked; yaw and pitch wobble a little, as if fighting the pull.
    const cyc = 60;
    const ph = (t % cyc) / cyc;
    const s = ph < 0.5 ? ph * 2 : 2 - ph * 2;
    const ease = s * s * (3 - 2 * s);
    ship.position.lerpVectors(shipStart, shipEnd, ease);
    ship.position.x += Math.cos(t * 0.22) * 1.1;
    ship.position.y += Math.sin(t * 0.22) * 0.7;
    ship.rotation.y = 0.11 + Math.sin(t * 0.15) * 0.06;
    ship.rotation.x = 0.22 + Math.sin(t * 0.3) * 0.03;
    ship.rotation.z = 0.45 + Math.sin(t * 0.5) * 0.1;
    shipLight.position.set(ship.position.x + 2, ship.position.y + 2, ship.position.z + 7);
    const glowScale = 1.5 + Math.sin(t * 6) * 0.3;
    for (const g of engineGlows) g.scale.set(glowScale, glowScale, 1);
    // Planets hang almost still: a slow bob only, faces stay readable.
    for (const p of planets) {
      p.position.y = p.userData.baseY + Math.sin(t * 0.4 + p.userData.phase) * 0.35;
    }
    void quality;
  }

  function onResize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return { scene, camera, update, onResize, setQuality, ship, hole, holePos: HOLE_POS.clone(), planets, shipStart: shipStart.clone(), shipEnd: shipEnd.clone() };
}
