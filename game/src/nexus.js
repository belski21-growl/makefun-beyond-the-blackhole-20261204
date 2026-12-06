// nexus.js - Nexus Prime surface content (M4). Builds the two landing
// zones on top of the shared terrain from terrain.js.
// Design references (researched before building):
// - Coruscant Eastern Spaceport (Star Wars): terminals with elegant
//   flowing curves, long curved walkway beside the pads, big info
//   displays above the walkway, white shells with gray floors.
// - Mass Effect Citadel Presidium: swooping curves cutting across
//   vertical lines, parkland ring with a lake and a central tower,
//   holo terminals (Avina) at key points, glowing signage.
// - Star Citizen Lorville / Teasa Spaceport: walled city, blue holo
//   signs floating above the landing zone, red-white pads, customs
//   terminal with shops and rentals.
// Those three gave the same recipe: curved white/teal shells, a ring
// landmark, patterned pads with edge lights, floating holo panels,
// glowing shop signs, and slim alien figures standing where people
// would actually wait (pads, shops, gardens).

import { mulberry32, scatterPositions } from './terrain.js';

const EYE = 1.7;

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0.15 }, opts || {}));
}
function glow(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.9 : opacity });
}
function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}
function cyl(rt, rb, h, mat, seg) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), mat);
}

// Glowing text sign from a canvas texture. No network, no font files.
function makeSign(text, fg, bg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg || '#0a1420';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg || '#55d9e8';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg || '#55d9e8';
  g.font = 'bold 64px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  return m;
}

// Curved tower: stacked cylinders with a dome or ring roof, never a
// plain repeated box. Seeded variation in height, radius and trim.
function curvedTower(rng, h, accent) {
  const g = new THREE.Group();
  const bodyMat = std(0xd8dee8, { roughness: 0.5, metalness: 0.2 });
  const trimMat = std(accent, { roughness: 0.4, metalness: 0.4, emissive: accent, emissiveIntensity: 0.25 });
  const body = cyl(2.6 + rng() * 1.4, 3.0 + rng() * 1.4, h, bodyMat, 24);
  body.position.y = h / 2;
  g.add(body);
  // Window band: thin glowing ring partway up. Tall towers get a
  // second, lower band so the shaft is not one blank stretch.
  const band = cyl(2.75 + rng() * 1.2, 2.75 + rng() * 1.2, 0.5, glow(accent, 0.85), 24);
  band.position.y = h * (0.55 + rng() * 0.2);
  g.add(band);
  if (h > 16) {
    const band2 = cyl(2.9 + rng(), 2.9 + rng(), 0.4, glow(accent, 0.7), 24);
    band2.position.y = h * 0.3;
    g.add(band2);
  }
  // Roof: dome, flat ring plus cap, or spire cone with a glowing tip.
  const roofRoll = rng();
  if (roofRoll < 0.4) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6 + rng(), 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), trimMat);
    dome.position.y = h;
    g.add(dome);
  } else if (roofRoll < 0.7) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.35, 10, 28), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h + 0.3;
    g.add(ring);
    const cap = cyl(1.2, 1.6, 1.2, bodyMat, 16);
    cap.position.y = h + 0.6;
    g.add(cap);
  } else {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.8, h * 0.35, 12), trimMat);
    spire.position.y = h + h * 0.175;
    g.add(spire);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), glow(accent, 1));
    tip.position.y = h + h * 0.35 + 0.3;
    g.add(tip);
  }
  return g;
}

// Landing pad: patterned disc with a glowing ring, center mark and
// edge lights. Pads read as pads from the air and from the ground.
function landingPad(r, accent) {
  const g = new THREE.Group();
  const disc = cyl(r, r, 0.35, std(0x3a4356, { roughness: 0.55, metalness: 0.45 }), 36);
  disc.position.y = 0.18;
  g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r - 0.5, 0.16, 8, 48), glow(accent, 0.95));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.4;
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.RingGeometry(r * 0.45, r * 0.55, 40), glow(0xffffff, 0.55));
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.38;
  g.add(inner);
  const center = new THREE.Mesh(new THREE.CircleGeometry(r * 0.16, 24), glow(accent, 0.9));
  center.rotation.x = -Math.PI / 2;
  center.position.y = 0.38;
  g.add(center);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), glow(accent, 1));
    lamp.position.set(Math.cos(a) * (r + 0.4), 0.55, Math.sin(a) * (r + 0.4));
    g.add(lamp);
  }
  return g;
}

// Slim alien figure: tapered body, round head, glowing visor. Stands
// where a person would wait, never scattered at random.
function alienFigure(color, visor) {
  const g = new THREE.Group();
  const body = cyl(0.22, 0.42, 1.35, std(color, { roughness: 0.6 }), 12);
  body.position.y = 0.85;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), std(color, { roughness: 0.5 }));
  head.position.y = 1.75;
  head.scale.y = 1.25;
  g.add(head);
  const eye = box(0.34, 0.09, 0.06, glow(visor, 1));
  eye.position.set(0, 1.78, 0.26);
  g.add(eye);
  // Thin antenna, a cheap silhouette cue.
  const ant = cyl(0.02, 0.02, 0.4, std(0x888888, { metalness: 0.8, roughness: 0.3 }), 6);
  ant.position.set(0.12, 2.2, 0);
  ant.rotation.z = -0.3;
  g.add(ant);
  return g;
}

// Lamp post with a warm glowing globe.
function lampPost(color) {
  const g = new THREE.Group();
  const pole = cyl(0.07, 0.1, 3.2, std(0x39424f, { metalness: 0.6, roughness: 0.4 }), 8);
  pole.position.y = 1.6;
  g.add(pole);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), glow(color, 1));
  globe.position.y = 3.35;
  g.add(globe);
  return g;
}

// Floating holo panel: transparent glowing plane on a thin pole, tilted
// slightly like a departure board.
function holoPanel(color, w, h) {
  const g = new THREE.Group();
  const pole = cyl(0.06, 0.08, 2.6, std(0x39424f, { metalness: 0.6, roughness: 0.4 }), 8);
  pole.position.y = 1.3;
  g.add(pole);
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  panel.position.y = 3.4;
  panel.rotation.y = 0.4;
  g.add(panel);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.15, h + 0.15),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  frame.position.set(0, 3.4, -0.02);
  frame.rotation.y = 0.4;
  g.add(frame);
  return g;
}

// Small shop kiosk: curved shell plus a glowing sign.
function shopKiosk(label, accent) {
  const g = new THREE.Group();
  const shell = cyl(2.2, 2.5, 2.6, std(0xe8e2d4, { roughness: 0.5, metalness: 0.15 }), 20);
  shell.position.y = 1.3;
  g.add(shell);
  const roof = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    std(accent, { roughness: 0.4, metalness: 0.3, emissive: accent, emissiveIntensity: 0.3 }));
  roof.position.y = 2.6;
  g.add(roof);
  const sign = makeSign(label, '#ffffff', '#10172b');
  sign.position.set(0, 2.1, 2.45);
  g.add(sign);
  // Counter slit, warm inside.
  const counter = box(1.8, 0.9, 0.15, glow(0xffc857, 0.9));
  counter.position.set(0, 0.7, 2.42);
  g.add(counter);
  return g;
}

// Distant skyline silhouette ring: dark towers with a few lit windows,
// so the horizon is a city, not empty fog.
function skyline(rng, radius, count) {
  const g = new THREE.Group();
  const mat = std(0x2a3648, { roughness: 0.9, metalness: 0.1 });
  const winMat = glow(0xffc857, 0.8);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.2;
    const h = 14 + rng() * 22;
    const w = 3 + rng() * 3;
    const t = cyl(w, w + 1, h, mat, 8);
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    t.position.set(x, h / 2 - 1, z);
    g.add(t);
    if (rng() > 0.4) {
      const win = box(0.4, h * 0.5, 0.1, winMat);
      win.position.set(x - w * 0.4, h * 0.45, z + w * 0.9);
      win.lookAt(0, h * 0.45, 0);
      g.add(win);
    }
  }
  return g;
}

// --- Central Spaceport: dense, urban, pad ring around the Grand
// Departure Ring. Spawn (0, 8) faces the ring at (0, -20).
function buildCentral(terrain) {
  const rng = mulberry32(4101);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  // Grand Departure Ring landmark, M14b bigger and brighter: radius
  // 9.5, tube 1.2, stronger cyan emissive, a second thin outer ring
  // and a light ring on the base platform, so it dominates the plaza
  // instead of reading as a plain silver hoop.
  const ring = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(9.5, 1.2, 14, 48),
    std(0xd8dee8, { roughness: 0.4, metalness: 0.5, emissive: 0x55d9e8, emissiveIntensity: 0.55 }));
  torus.position.y = 11;
  ring.add(torus);
  const innerGlow = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.35, 8, 48), glow(0x55d9e8, 1));
  innerGlow.position.y = 11;
  ring.add(innerGlow);
  const outerGlow = new THREE.Mesh(new THREE.TorusGeometry(10.9, 0.18, 8, 48), glow(0x55d9e8, 0.8));
  outerGlow.position.y = 11;
  ring.add(outerGlow);
  for (const s of [-1, 1]) {
    const leg = cyl(0.9, 1.2, 8.5, std(0x39424f, { metalness: 0.5, roughness: 0.4 }), 10);
    leg.position.set(s * 6.6, 4.25, 0);
    leg.rotation.z = s * 0.35;
    ring.add(leg);
  }
  const base = cyl(12, 13, 0.8, std(0x3a4356, { roughness: 0.6, metalness: 0.4 }), 36);
  base.position.y = 0.4;
  ring.add(base);
  const baseGlow = new THREE.Mesh(new THREE.RingGeometry(9.2, 10.2, 48), glow(0x55d9e8, 0.6));
  baseGlow.rotation.x = -Math.PI / 2;
  baseGlow.position.y = 0.85;
  ring.add(baseGlow);
  ring.position.set(0, h(0, -20), -20);
  g.add(ring);

  // M14b central spire: the tallest, most iconic tower on Nexus
  // Prime, rising behind the ring at (0, -36). Tapered shaft, two
  // glowing window bands, a crown cone and a gold beacon light, so
  // the skyline has one peak the eye lands on. Kept clear of the
  // scattered towers by the avoid entry below.
  const spire = new THREE.Group();
  const spireBase = cyl(3.6, 4.6, 12, std(0xd8dee8, { roughness: 0.5, metalness: 0.2 }), 24);
  spireBase.position.y = 6;
  spire.add(spireBase);
  const spireMid = cyl(2.4, 3.2, 9, std(0xb8c8d8, { roughness: 0.45, metalness: 0.3 }), 20);
  spireMid.position.y = 16.5;
  spire.add(spireMid);
  for (const by of [8, 18]) {
    const sband = cyl(3.3, 3.3, 0.5, glow(0x55d9e8, 0.9), 24);
    sband.position.y = by;
    spire.add(sband);
  }
  const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 16),
    std(0x55d9e8, { roughness: 0.35, metalness: 0.4, emissive: 0x55d9e8, emissiveIntensity: 0.5 }));
  crown.position.y = 23.5;
  spire.add(crown);
  const spireBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), glow(0xffc857, 1));
  spireBeacon.position.y = 26.4;
  spire.add(spireBeacon);
  const spireLight = new THREE.PointLight(0x55d9e8, 0.9, 50);
  spireLight.position.y = 24;
  spire.add(spireLight);
  spire.position.set(0, h(0, -36), -36);
  g.add(spire);

  // Landing pads ringing the plaza.
  const pads = [[-17, -4, 6], [17, -4, 6], [-13, 16, 5], [14, 15, 5]];
  for (const [x, z, r] of pads) {
    const p = landingPad(r, 0xffc857);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }

  // Elevated walkway along the LEFT side of the plaza, parallel to the
  // spawn sightline, so it frames the view of the ring instead of
  // cutting across it. The player walks under it, not on it.
  const walk = new THREE.Group();
  const deck = box(20, 0.4, 3.2, std(0x8a94a6, { roughness: 0.5, metalness: 0.4 }));
  deck.position.y = 3.4;
  walk.add(deck);
  const edge = box(20, 0.12, 0.12, glow(0x55d9e8, 1));
  edge.position.set(0, 3.65, 1.6);
  walk.add(edge);
  const edge2 = edge.clone();
  edge2.position.z = -1.6;
  walk.add(edge2);
  for (const px of [-8, -3, 3, 8]) {
    const pillar = cyl(0.28, 0.36, 3.2, std(0x39424f, { metalness: 0.5, roughness: 0.4 }), 8);
    pillar.position.set(px, 1.6, 0);
    walk.add(pillar);
  }
  walk.rotation.y = Math.PI / 2;
  walk.position.set(-15, h(-15, -4), -4);
  g.add(walk);

  // Glowing guide strips on the plaza floor, leading from the spawn
  // toward the Departure Ring, plus cargo crates by the pads so the
  // near field is not empty pavement.
  for (const gx of [-1.2, 0, 1.2]) {
    const strip = box(0.3, 0.06, 15, glow(gx === 0 ? 0x55d9e8 : 0xffc857, 0.9));
    strip.position.set(gx, 0.12, -2);
    g.add(strip);
  }
  const crateCols = [0x8a6a3a, 0x3a6a8a, 0x6a8a3a, 0x8a3a3a];
  const crates = [[-11, -6], [-9.5, -7.5], [12, -8], [13.5, -6.5], [-20, 2]];
  for (let i = 0; i < crates.length; i++) {
    const [cx, cz] = crates[i];
    const crate = box(1.4 + (i % 2) * 0.5, 1.2 + (i % 3) * 0.4, 1.4, std(crateCols[i % 4], { roughness: 0.8, metalness: 0.2 }));
    crate.position.set(cx, h(cx, cz) + 0.7, cz);
    crate.rotation.y = i * 0.7;
    g.add(crate);
  }
  // M7 near-field foreground around the spawn (0, 8): two crates and a
  // lamp post just in front of the player, so the bottom of the first
  // frame is not bare pavement. Kept clear of the guide strips.
  for (const [cx, cz, s] of [[3.2, 4.5, 1.2], [-3.4, 3.2, 1.0]]) {
    const crate = box(1.3 * s, 1.1 * s, 1.3 * s, std(0x3a6a8a, { roughness: 0.8, metalness: 0.2 }));
    crate.position.set(cx, h(cx, cz) + 0.55 * s, cz);
    crate.rotation.y = 0.5;
    g.add(crate);
  }
  const nearLamp = lampPost(0xffc857);
  nearLamp.position.set(4.6, h(4.6, 7), 7);
  g.add(nearLamp);

  // Curved towers around the plaza edge, seeded heights and accents.
  const towerSpots = scatterPositions(rng, 11, {
    minR: 30, maxR: 48,
    avoid: [{ x: 0, z: 8, r: 8 }, { x: 0, z: -20, r: 14 }, { x: 0, z: -36, r: 9 }],
    minGap: 6,
  });
  const accents = [0x55d9e8, 0xffc857, 0x7655d9, 0xff8066];
  for (let i = 0; i < towerSpots.length; i++) {
    const s = towerSpots[i];
    const t = curvedTower(rng, 9 + rng() * 14, accents[i % accents.length]);
    t.position.set(s.x, h(s.x, s.z), s.z);
    g.add(t);
  }

  // Shop row with glowing signs, facing the plaza.
  const shops = [
    { label: 'TRADE', x: -11, z: 2, accent: 0xffc857 },
    { label: 'REPAIR', x: 11, z: 3, accent: 0x55d9e8 },
    { label: 'CANTINA', x: -8, z: -12, accent: 0xff8066 },
  ];
  for (const s of shops) {
    const k = shopKiosk(s.label, s.accent);
    k.position.set(s.x, h(s.x, s.z), s.z);
    k.rotation.y = Math.atan2(-s.x, -s.z);
    g.add(k);
  }

  // Holo departure boards near the pads. The third board used to sit
  // at (0, 12), directly behind the Central spawn: in first-person
  // the camera was 4m in front of it, but the M10 TPS camera sits
  // 4.5m behind the player, right inside the translucent panel, and
  // the whole spawn view washed cyan. Moved to (0, 17), behind the
  // spawn camera and still next to the pads.
  for (const [x, z] of [[-9, -8], [9, -9], [0, 17]]) {
    const p = holoPanel(0x55d9e8, 3.2, 1.8);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }

  // Lamp posts ringing the plaza.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 24, z = Math.sin(a) * 24;
    const l = lampPost(0xffc857);
    l.position.set(x, h(x, z), z);
    g.add(l);
  }

  // Alien figures waiting where people wait: pads, shops, ring base.
  const aliens = [
    { x: -13, z: -1, c: 0x7fb069, v: 0x55d9e8, face: -2.2 },
    { x: 13, z: -1, c: 0x5b8dd9, v: 0xffc857, face: 2.2 },
    { x: -10, z: 4.5, c: 0xd97b29, v: 0x55d9e8, face: 0.4 },
    { x: 10, z: 5.5, c: 0x9b7fd4, v: 0xff8066, face: -0.4 },
    { x: 3, z: -9, c: 0x7fb069, v: 0xffc857, face: 3.1 },
    { x: -3, z: 12, c: 0x5b8dd9, v: 0x55d9e8, face: 0.1 },
  ];
  for (const a of aliens) {
    const f = alienFigure(a.c, a.v);
    f.position.set(a.x, h(a.x, a.z), a.z);
    f.rotation.y = a.face;
    g.add(f);
  }

  // Warm light over the ring, cool light over the plaza.
  const warm = new THREE.PointLight(0xffc857, 0.9, 40);
  warm.position.set(0, 8, -14);
  g.add(warm);
  const cool = new THREE.PointLight(0x55d9e8, 0.6, 36);
  cool.position.set(0, 6, 8);
  g.add(cool);

  g.add(skyline(rng, 72, 16));
  return g;
}

// --- Holo Gardens: open, quiet, glowing pools and a floating holo
// tree. Spawn (8, -6) faces the tree at (0, -16).
function buildHolo(terrain) {
  const rng = mulberry32(7703);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  // Floating Holo Tree landmark: dark trunk, stacked translucent
  // glowing canopy spheres, slowly pulsing light.
  const tree = new THREE.Group();
  const trunk = cyl(0.5, 0.9, 5, std(0x6a7a8c, { roughness: 0.6, emissive: 0x1a3a3a, emissiveIntensity: 0.5 }), 12);
  trunk.position.y = 2.5;
  tree.add(trunk);
  const trunkRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 20), glow(0x55d9e8, 0.9));
  trunkRing.rotation.x = Math.PI / 2;
  trunkRing.position.y = 4.6;
  tree.add(trunkRing);
  const canopyCols = [0x55d9e8, 0x7be495, 0x9b7fd4];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(3.6 - i * 0.8, 20, 14),
      new THREE.MeshBasicMaterial({ color: canopyCols[i], transparent: true, opacity: 0.4 })
    );
    s.position.y = 6.5 + i * 2.4;
    s.scale.y = 0.75;
    tree.add(s);
  }
  // Orbiting light motes around the canopy.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glow(0x7be495, 1));
    mote.position.set(Math.cos(a) * 4.4, 7 + (i % 3) * 1.6, Math.sin(a) * 4.4);
    tree.add(mote);
  }
  const treeLight = new THREE.PointLight(0x55d9e8, 1.1, 42);
  treeLight.position.y = 8;
  tree.add(treeLight);
  tree.position.set(0, h(0, -16), -16);
  g.add(tree);

  // Glowing pools with rims.
  const pools = [[-12, -10, 3.2, 0x55d9e8], [10, -14, 2.6, 0x7be495], [-6, 10, 2.8, 0x9b7fd4], [13, 6, 2.2, 0x55d9e8]];
  for (const [x, z, r, col] of pools) {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 28),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, h(x, z) + 0.12, z);
    g.add(pool);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 8, 36), glow(col, 0.9));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, h(x, z) + 0.15, z);
    g.add(rim);
  }

  // Light trees: dark trunk, glowing canopy spheres.
  const treeSpots = scatterPositions(rng, 14, {
    minR: 12, maxR: 46,
    avoid: [{ x: 0, z: -16, r: 9 }, { x: 8, z: -6, r: 6 }, { x: -12, z: -10, r: 4 }, { x: 10, z: -14, r: 4 }],
    minGap: 5,
  });
  const leafCols = [0x7be495, 0x55d9e8, 0xff9ecb, 0x9b7fd4];
  for (let i = 0; i < treeSpots.length; i++) {
    const s = treeSpots[i];
    const col = leafCols[i % leafCols.length];
    const t = new THREE.Group();
    const trunk2 = cyl(0.18, 0.3, 2.2 * s.s, std(0x3a2f28, { roughness: 0.9 }), 8);
    trunk2.position.y = 1.1 * s.s;
    t.add(trunk2);
    for (let j = 0; j < 3; j++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.9 * s.s, 12, 10),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
      leaf.position.set((j - 1) * 0.7 * s.s, (2.4 + j * 0.55) * s.s, (j % 2 ? 0.4 : -0.3) * s.s);
      t.add(leaf);
    }
    t.position.set(s.x, h(s.x, s.z), s.z);
    g.add(t);
  }

  // Stone paths: flat light strips from the spawn toward the tree
  // and around the pools.
  const pathMat = std(0x4a5a68, { roughness: 0.8 });
  const paths = [
    { x: 3, z: -12, w: 1.6, d: 7, ry: 0.5 },
    { x: -4, z: 2, w: 1.6, d: 12, ry: -0.6 },
    { x: 6, z: 4, w: 1.5, d: 8, ry: 1.1 },
  ];
  for (const p of paths) {
    const strip = box(p.w, 0.12, p.d, pathMat);
    strip.position.set(p.x, h(p.x, p.z) + 0.08, p.z);
    strip.rotation.y = p.ry;
    g.add(strip);
  }

  // M7 near-field foreground around the spawn (8, -6): two small light
  // trees and a bench just in front of the player, so the bottom of
  // the first frame is not bare ground.
  for (const [tx, tz, col] of [[4, -2, 0x7be495], [11, -2, 0x55d9e8]]) {
    const t = new THREE.Group();
    const trunk2 = cyl(0.15, 0.25, 1.8, std(0x3a2f28, { roughness: 0.9 }), 8);
    trunk2.position.y = 0.9;
    t.add(trunk2);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
    leaf.position.y = 2.2;
    t.add(leaf);
    t.position.set(tx, h(tx, tz), tz);
    g.add(t);
  }
  const nearBench = box(2.2, 0.25, 0.7, std(0x6b5a44, { roughness: 0.85 }));
  nearBench.position.set(5, h(5, -3) + 0.55, -3);
  nearBench.rotation.y = 0.6;
  g.add(nearBench);

  // Two low curved pavilions at the garden edge.
  for (const [x, z, accent] of [[-20, 12, 0x55d9e8], [20, -2, 0x7be495]]) {
    const pav = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      std(0xd8dee8, { roughness: 0.5, metalness: 0.2, emissive: accent, emissiveIntensity: 0.15 }));
    dome.position.y = 1.2;
    pav.add(dome);
    const base2 = cyl(3.6, 3.9, 1.2, std(0x3a4356, { roughness: 0.7 }), 20);
    base2.position.y = 0.6;
    pav.add(base2);
    pav.position.set(x, h(x, z), z);
    g.add(pav);
  }

  // Benches near the pools.
  for (const [x, z, ry] of [[-8, -7, 0.8], [7, -11, -0.5], [-3, 12, 2.6]]) {
    const bench = box(2.2, 0.25, 0.7, std(0x6b5a44, { roughness: 0.85 }));
    bench.position.set(x, h(x, z) + 0.55, z);
    bench.rotation.y = ry;
    g.add(bench);
    for (const bx of [-0.9, 0.9]) {
      const leg = box(0.18, 0.55, 0.6, std(0x39424f, { metalness: 0.5, roughness: 0.4 }));
      leg.position.set(x + bx * Math.cos(ry), h(x, z) + 0.28, z - bx * Math.sin(ry));
      g.add(leg);
    }
  }

  // A few holo panels, smaller and greener than the spaceport boards.
  for (const [x, z] of [[-5, -12], [6, 0]]) {
    const p = holoPanel(0x7be495, 2.2, 1.3);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }

  // Cyan lamps, sparse, along the paths.
  for (const [x, z] of [[2, -8], [-2, 6], [10, 2], [-10, 2]]) {
    const l = lampPost(0x55d9e8);
    l.position.set(x, h(x, z), z);
    g.add(l);
  }

  // Alien figures: two by the tree, one by a pool.
  const aliens = [
    { x: 3.5, z: -11, c: 0x7fb069, v: 0x55d9e8, face: -2.6 },
    { x: -3.5, z: -12, c: 0x5b8dd9, v: 0x7be495, face: 2.6 },
    { x: -9, z: -7, c: 0xd97b29, v: 0x55d9e8, face: 1.2 },
  ];
  for (const a of aliens) {
    const f = alienFigure(a.c, a.v);
    f.position.set(a.x, h(a.x, a.z), a.z);
    f.rotation.y = a.face;
    g.add(f);
  }

  g.add(skyline(rng, 78, 10));
  return g;
}

// Build one Nexus Prime zone. terrain is the object returned by
// createTerrain; the zone group sits on top of it.
export function buildNexusZone(zoneId, terrain) {
  if (zoneId === 'holo') return buildHolo(terrain);
  return buildCentral(terrain);
}

export { EYE };
