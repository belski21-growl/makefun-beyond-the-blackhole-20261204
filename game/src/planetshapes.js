// planetshapes.js - M12-shapes: planet silhouettes that read like the
// moodboard, in flight view. Each planet is a THREE.Group built from
// primitives only (no textures, no network, deterministic seeds). The
// group is placed at the planet position and lookAt(0,0,0), so local
// +Z points at the incoming ship: the readable face is the approach
// face. Clearance rule: tall features sit at least 35 deg off the
// approach axis, so the landing endpoint (0.9 x pos, gap 5.2 / 5.8 /
// 9.4 u on Nexus / Donutopia / Hollowveil) never ends inside a feature.
// Face features (eyes, A, pagoda base) sit almost flush, at most 2 u
// proud of the sphere. No em dashes anywhere.

import { mulberry32 } from './menu.js';

const SPRINKLE_COLORS = [0xff5a5a, 0x55d9e8, 0xffc857, 0x7655d9, 0x7be495, 0xffffff, 0xff8fb3];

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign(
    { color, roughness: 0.65, metalness: 0.1, emissive: color, emissiveIntensity: 0.15 }, opts || {}));
}

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  return m;
}

function add(parent, mesh, x, y, z) {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Donutopia: the planet IS a donut. Dough torus, pink frosting torus
// arc on the front face, chocolate drizzle arc, seeded sprinkles on
// the frosting, two mini donut moons. Torus axis is local Z, so the
// hole faces the incoming ship. Outer edge 17.5 u, tube depth 5 u,
// so the landing endpoint (20.8 u out along +Z) clears it by 15 u.
function buildDonut() {
  const g = new THREE.Group();
  const dough = new THREE.Mesh(new THREE.TorusGeometry(12, 5, 20, 48), std(0xe8b06a, { roughness: 0.55 }));
  g.add(dough);
  const frosting = new THREE.Mesh(
    new THREE.TorusGeometry(12, 5.35, 20, 48, 4.4),
    std(0xff6fa5, { roughness: 0.45, emissiveIntensity: 0.3 }));
  frosting.rotation.z = -0.63; // gap of the arc sits at the bottom
  frosting.position.z = 0.8; // frosting bulges over the front face
  g.add(frosting);
  const drizzle = new THREE.Mesh(
    new THREE.TorusGeometry(12, 5.5, 12, 48, 1.1),
    std(0x6b3a1f, { roughness: 0.5, emissiveIntensity: 0.1 }));
  drizzle.rotation.z = 2.2;
  drizzle.position.z = 0.9;
  g.add(drizzle);
  // Sprinkles: small bars seated on the frosting torus surface.
  const rng = mulberry32(5202);
  for (let i = 0; i < 46; i++) {
    const u = rng() * Math.PI * 2;
    const v = (0.15 + rng() * 0.7) * Math.PI; // front face of the tube
    const rr = 12 + 5.35 * Math.cos(v);
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.3, 0.3),
      std(SPRINKLE_COLORS[i % SPRINKLE_COLORS.length], { roughness: 0.4, emissiveIntensity: 0.35 }));
    s.position.set(rr * Math.cos(u), rr * Math.sin(u), 0.8 + 5.35 * Math.sin(v));
    s.rotation.set((rng() - 0.5) * 0.9, (rng() - 0.5) * 0.9, u + Math.PI / 2);
    g.add(s);
  }
  // Two mini donut moons, off axis so they never block the landing line.
  const moon1 = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.65, 10, 24), std(0xffd6ea, { roughness: 0.45, emissiveIntensity: 0.3 }));
  add(g, moon1, 15, 13, -6);
  moon1.rotation.set(0.6, 0.4, 0);
  const moon2 = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.55, 10, 24), std(0xfff6e8, { roughness: 0.45, emissiveIntensity: 0.3 }));
  add(g, moon2, -17, 9, 3);
  moon2.rotation.set(-0.5, 0.8, 0.3);
  return g;
}

// Letterverse: gold stone A monument standing on the sphere, leaning
// slightly back, plus floating glyph cubes. The A is 15 u tall and
// sits 36 deg off the approach axis, so its top clears the landing
// endpoint by more than 15 u.
function buildLetter() {
  const g = new THREE.Group();
  const gold = std(0xd9a441, { roughness: 0.5, emissiveIntensity: 0.4 });
  const stone = std(0x8a7a52, { roughness: 0.85, emissiveIntensity: 0.05 });
  const a = new THREE.Group();
  // Legs lean IN toward the apex: left leg rotation.z negative,
  // right leg positive (a positive z rotation moves a leg top toward
  // -x). The first build had the signs swapped and read as a V.
  const legL = box(1.9, 15, 1.9, gold);
  legL.rotation.z = -0.32; legL.position.set(-3.1, 0, 0);
  const legR = box(1.9, 15, 1.9, gold);
  legR.rotation.z = 0.32; legR.position.set(3.1, 0, 0);
  const bar = box(7.2, 1.7, 1.7, gold);
  bar.position.set(0, 2.0, 0);
  const apex = box(3.2, 2.4, 2.2, gold);
  apex.position.set(0, 7.0, 0);
  const base = box(11, 1.4, 6.5, stone);
  base.position.set(0, -7.9, 0);
  a.add(legL, legR, bar, apex, base);
  a.position.set(0, 4, 15.5);
  a.rotation.x = -0.22; // lean back onto the sphere
  g.add(a);
  // Floating glyph cubes: B, C and friends as small gold blocks.
  const rng = mulberry32(9201);
  for (let i = 0; i < 5; i++) {
    const c = box(2.2, 2.2, 2.2, i % 2 ? gold : stone);
    const ang = 0.5 + i * 0.9;
    c.position.set(Math.cos(ang) * 19, 8 + rng() * 8, Math.sin(ang) * 12 - 2);
    c.rotation.set(rng(), rng() * 2, rng());
    g.add(c);
  }
  return g;
}

// Hollowveil: icy skull face on the approach side (black eye voids
// with pink glow, jagged fang mouth), dark spires with pink windows
// on top, and a translucent ghost drifting off the shoulder.
function buildHollow() {
  const g = new THREE.Group();
  const voidMat = std(0x05030a, { roughness: 0.9, emissive: 0x000000, emissiveIntensity: 0 });
  const pinkGlow = std(0xff6fa5, { roughness: 0.4, emissiveIntensity: 0.9 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 16), voidMat);
    eye.scale.set(1, 1.35, 0.45);
    add(g, eye, s * 5.2, 3.5, 15.8);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), pinkGlow);
    add(g, glint, s * 5.2, 2.2, 17.2);
  }
  // Fang mouth: alternating up/down cones along a grin.
  for (let i = 0; i < 6; i++) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 4), voidMat);
    fang.position.set(-6.2 + i * 2.5, -6.2, 16.0);
    fang.rotation.z = Math.PI * (i % 2); // alternate up and down
    g.add(fang);
  }
  // Dark spires with pink lit windows, on the top of the sphere.
  const spireMat = std(0x1a1426, { roughness: 0.85, emissiveIntensity: 0.05 });
  const spires = [[-8, 15, -3, 11], [7, 16, -4, 13], [0, 17, -8, 9]];
  for (const [x, y, z, h] of spires) {
    const t = box(2.4, h, 2.4, spireMat);
    add(g, t, x, y, z);
    for (let w = 0; w < 3; w++) {
      const win = box(0.6, 0.6, 0.3, pinkGlow);
      add(g, win, x, y - h / 2 + 2 + w * 3, z + 1.3);
    }
  }
  // Little ghost: pale body, skirt cone, black eyes.
  const ghostMat = new THREE.MeshStandardMaterial({
    color: 0xdde8ff, roughness: 0.4, transparent: true, opacity: 0.6,
    emissive: 0x8fb8ff, emissiveIntensity: 0.35,
  });
  const ghost = new THREE.Group();
  const gBody = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), ghostMat);
  gBody.position.y = 1.2;
  const gSkirt = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 16, 1, true), ghostMat);
  gSkirt.rotation.x = Math.PI;
  gSkirt.position.y = -0.6;
  ghost.add(gBody, gSkirt);
  for (const s of [-1, 1]) {
    const ge = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), voidMat);
    ge.position.set(s * 0.8, 1.6, 1.9);
    ghost.add(ge);
  }
  ghost.position.set(13, 9, 8);
  ghost.rotation.y = -0.5;
  g.add(ghost);
  return g;
}

// Toonworld: mushroom houses with white dot caps on the near-top,
// plus a three band rainbow arc over the pole.
// M14b: the old stems were single plain-white cylinders (1.1/1.5
// radius, 3.6 tall) tilted 0.25 rad, which read as floating white
// boxes under the caps. Now each stem is slimmer and taller (4.6),
// two-tone warm cream (darker shaded foot, lighter top) with a collar
// ring under the cap, and the lean is halved to 0.12 rad so the stem
// base stays planted on the sphere.
function buildToon() {
  const g = new THREE.Group();
  const stemFootMat = std(0xe8c88f, { roughness: 0.6, emissiveIntensity: 0.2 });
  const stemMat = std(0xf6e0b0, { roughness: 0.6, emissiveIntensity: 0.2 });
  const capMat = std(0xff4d6d, { roughness: 0.5, emissiveIntensity: 0.3 });
  const dotMat = std(0xffffff, { roughness: 0.5, emissiveIntensity: 0.3 });
  const spots = [[-7, 7, 12, 1], [8, 6, 11, 1.25], [0, 10, 7, 0.85]];
  for (const [x, y, z, s] of spots) {
    const mush = new THREE.Group();
    // Two-tone stem: darker warm foot shading into a lighter cream
    // top, so the stem has depth instead of one flat white block.
    const stemFoot = new THREE.Mesh(new THREE.CylinderGeometry(1.0 * s, 1.25 * s, 1.8 * s, 12), stemFootMat);
    stemFoot.position.y = 0.9 * s;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * s, 1.05 * s, 2.8 * s, 12), stemMat);
    stem.position.y = 3.2 * s;
    // Collar ring where the stem meets the cap.
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.0 * s, 0.18 * s, 8, 20), stemFootMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 4.5 * s;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(3.1 * s, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    cap.scale.y = 0.72;
    cap.position.y = 4.6 * s;
    mush.add(stemFoot, stem, collar, cap);
    const rng = mulberry32(9101 + Math.round(x * 10));
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.45 * s, 8, 8), dotMat);
      const a = rng() * Math.PI * 2;
      d.position.set(Math.cos(a) * 1.9 * s, 4.6 * s + 1.4 * s + rng() * 0.7 * s, Math.sin(a) * 1.9 * s);
      mush.add(d);
    }
    mush.position.set(x, y, z);
    mush.rotation.x = -0.12;
    g.add(mush);
  }
  // Rainbow: three thin arcs over the top of the sphere.
  const bow = new THREE.Group();
  const bands = [[13, 0xff5a5a], [14.6, 0xffc857], [16.2, 0x55d9e8]];
  for (const [r, col] of bands) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.55, 8, 48, Math.PI),
      std(col, { roughness: 0.5, emissiveIntensity: 0.4 }));
    bow.add(arc);
  }
  bow.position.set(0, 9, -5);
  bow.rotation.x = -0.35;
  g.add(bow);
  return g;
}

// Astra Anime: red pagoda with pyramid roofs, a small torii gate,
// and seeded sakura petals scattered over the near hemisphere.
function buildAstra() {
  const g = new THREE.Group();
  const red = std(0x8a1f2d, { roughness: 0.55, emissiveIntensity: 0.2 });
  const cream = std(0xf5e6c8, { roughness: 0.6, emissiveIntensity: 0.2 });
  const pagoda = new THREE.Group();
  let y = 0;
  const tiers = [[7.5, 2.2], [5.6, 2.0], [3.9, 1.8]];
  for (const [w, h] of tiers) {
    const body = box(w, h, w, cream);
    body.position.y = y + h / 2;
    pagoda.add(body);
    y += h;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 1.8, 4), red);
    roof.position.y = y + 0.9;
    roof.rotation.y = Math.PI / 4;
    pagoda.add(roof);
    y += 0.6;
  }
  pagoda.position.set(0, 7, 13);
  pagoda.rotation.x = -0.2;
  g.add(pagoda);
  // Torii gate, red pillars and double lintel.
  const torii = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = box(0.7, 5, 0.7, red);
    p.position.set(s * 2.6, 2.5, 0);
    torii.add(p);
  }
  const lintelTop = box(7.2, 0.6, 0.9, red);
  lintelTop.position.y = 5.2;
  const lintelLow = box(6.0, 0.5, 0.7, red);
  lintelLow.position.y = 4.2;
  torii.add(lintelTop, lintelLow);
  torii.position.set(-11, 5, 10);
  torii.rotation.y = 0.5;
  g.add(torii);
  // Sakura petals on the near hemisphere.
  const rng = mulberry32(9202);
  const petalCols = [0xffb7d5, 0xff8fb3, 0xffd6e3];
  for (let i = 0; i < 42; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6),
      std(petalCols[i % 3], { roughness: 0.5, emissiveIntensity: 0.35 }));
    p.scale.set(1, 0.35, 1);
    const a = rng() * Math.PI * 2;
    const e = (rng() - 0.25) * 1.1; // bias to the near-top hemisphere
    const r = 17.3;
    p.position.set(
      Math.cos(a) * Math.cos(e) * r,
      Math.sin(e) * r + 2,
      Math.sin(a) * Math.cos(e) * r);
    // Keep petals on the approach side (local +Z) or the top.
    if (p.position.z < -4 && p.position.y < 6) p.position.z = -p.position.z * 0.4;
    p.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    g.add(p);
  }
  return g;
}

// Nexus Prime: spaceport city on the top hemisphere. M14b: the old
// build used six identical flat boxes with a window strip, which read
// as gray slabs from flight. Now the towers are tapered cylinders with
// varied height, width and color, a glowing window band, and one of
// three roofs (dome, spire cone with a red tip, ring plus cap), plus
// one tall central spire with glowing rings and a gold crown beacon
// as the iconic peak. The station ring is bigger (radius 21, tube
// 1.0), brighter, with a cyan rim light, six dock modules and running
// lights. All tall features sit at least 35 deg off the approach axis
// (local +Z faces the ship), clear of the landing endpoint.
function buildNexus() {
  const g = new THREE.Group();
  const rng = mulberry32(4101);
  const towerCols = [0x9fb4c8, 0x7d94a8, 0xb8c8d8, 0xc8b89a];
  const winCols = [0x55d9e8, 0xffc857, 0x7be495];
  for (let i = 0; i < 8; i++) {
    const h = 6 + rng() * 9;
    const w = 2.0 + rng() * 1.8;
    const ang = 0.5 + i * 0.78;
    const rad = 10 + rng() * 4;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad * 0.6 - 2;
    const col = towerCols[i % towerCols.length];
    const win = winCols[i % winCols.length];
    const t = new THREE.Group();
    // Tapered body: wider base, slimmer top, never a plain box.
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.72, w, h, 12),
      std(col, { roughness: 0.4, metalness: 0.35, emissiveIntensity: 0.12 }));
    body.position.y = h / 2;
    t.add(body);
    // Lit window band partway up.
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.76, w * 0.76, 0.45, 12),
      std(win, { roughness: 0.3, emissiveIntensity: 0.9 }));
    band.position.y = h * (0.55 + rng() * 0.2);
    t.add(band);
    // Roof: dome, spire cone with a glowing tip, or ring plus cap.
    const style = i % 3;
    if (style === 0) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.8, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        std(win, { roughness: 0.4, metalness: 0.3, emissiveIntensity: 0.5 }));
      dome.position.y = h;
      t.add(dome);
    } else if (style === 1) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h * 0.45, 10),
        std(col, { roughness: 0.4, metalness: 0.35, emissiveIntensity: 0.15 }));
      spire.position.y = h + h * 0.225;
      t.add(spire);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8),
        std(0xff5a5a, { roughness: 0.4, emissiveIntensity: 0.9 }));
      tip.position.y = h + h * 0.45 + 0.3;
      t.add(tip);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.7, 0.28, 8, 24),
        std(win, { roughness: 0.35, emissiveIntensity: 0.7 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h + 0.3;
      t.add(ring);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.35, w * 0.5, 1.0, 10),
        std(col, { roughness: 0.4, metalness: 0.35 }));
      cap.position.y = h + 0.7;
      t.add(cap);
    }
    t.position.set(x, 11, z);
    g.add(t);
  }
  // Central spire: the iconic peak, taller than every tower, slim
  // tapered shaft with two glowing cyan rings and a gold crown beacon.
  // At local (-11, 10, -9) it sits well off the approach axis.
  const spire = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.8, 17, 12),
    std(0xc8d4e0, { roughness: 0.35, metalness: 0.5, emissiveIntensity: 0.2 }));
  shaft.position.y = 8.5;
  spire.add(shaft);
  for (const ry of [6, 12]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 8, 28),
      std(0x55d9e8, { roughness: 0.3, emissiveIntensity: 0.9 }));
    r.rotation.x = Math.PI / 2;
    r.position.y = ry;
    spire.add(r);
  }
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.5, 12),
    std(0x55d9e8, { roughness: 0.3, metalness: 0.4, emissiveIntensity: 0.6 }));
  crown.position.y = 19.2;
  spire.add(crown);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 10),
    std(0xffc857, { roughness: 0.3, emissiveIntensity: 1.0 }));
  beacon.position.y = 22;
  spire.add(beacon);
  spire.position.set(-11, 10, -9);
  g.add(spire);
  // Station ring, silver, facing the incoming ship: bigger and
  // brighter than before, with a cyan rim light, six dock modules
  // and alternating running lights around the rim.
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(21, 1.0, 12, 72),
    std(0xd8e4f0, { roughness: 0.3, metalness: 0.55, emissiveIntensity: 0.35 }));
  g.add(ring);
  const rimGlow = new THREE.Mesh(
    new THREE.TorusGeometry(21, 0.3, 8, 72),
    std(0x55d9e8, { roughness: 0.3, emissiveIntensity: 1.0 }));
  rimGlow.position.z = 0.9;
  g.add(rimGlow);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.25;
    const dock = box(2.6, 1.4, 1.4, std(0xffc857, { roughness: 0.4, emissiveIntensity: 0.6 }));
    dock.position.set(Math.cos(a) * 21, Math.sin(a) * 21, 0);
    dock.rotation.z = a;
    g.add(dock);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8),
      std(i % 2 ? 0x55d9e8 : 0xff5a5a, { roughness: 0.3, emissiveIntensity: 1.0 }));
    lamp.position.set(Math.cos(a + 0.3) * 21, Math.sin(a + 0.3) * 21, 0.6);
    g.add(lamp);
  }
  return g;
}

const BUILDERS = {
  donut: buildDonut,
  letter: buildLetter,
  hollow: buildHollow,
  toon: buildToon,
  astra: buildAstra,
  nexus: buildNexus,
};

// Full planet group: sphere (except Donutopia, which is a torus) plus
// the moodboard shape features. Caller sets position first, then
// calls g.lookAt(0, 0, 0) so +Z faces the ship (lookAt at the origin
// is degenerate, so orientation must happen after positioning).
export function buildPlanetShape(p) {
  const g = new THREE.Group();
  if (p.id !== 'donut') {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(17, 32, 32),
      new THREE.MeshStandardMaterial({
        color: p.color, roughness: 0.7, metalness: 0.1,
        emissive: p.color, emissiveIntensity: 0.18,
      }));
    g.add(mesh);
  }
  const build = BUILDERS[p.id];
  if (build) g.add(build());
  return g;
}
