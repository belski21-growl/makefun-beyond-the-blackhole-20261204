// hollow.js - Hollowveil surface content (M5). Builds the two landing
// zones on top of the shared terrain from terrain.js.
// Design references (researched before building):
// - Old Noctis Forest (Summon Worlds): perpetual mist, crumbling
//   foundations, corroded metal frames like skeletal fingers, sickly
//   neon bioluminescence from debris, a severed tower whose neon
//   circuitry still flickers, bioluminescent fungi on dead wood.
// - Explorers in Ancient Ruins (DeviantArt): overgrown colossal broken
//   stone ruins, pale teal fog, warm orange firelight contrasting cool
//   teal tones, cinematic dark fantasy.
// - Heart of the Ancient Misty Grove (Deep Dream Generator): colossal
//   tree over ruins, bluish-green haze, light beams through mist,
//   broken columns and arches half-hidden by fog.
// The recipe taken from all three: dark rugged ground with controlled
// contrast (never one flat purple), teal fog with a warm focal light,
// broken leaning towers, glowing green/violet plants as focal points,
// and far silhouettes that stay mysterious.
// GATE_SITE marks the clearing where M6 will place the FIRST GATE:
// a ring of ancient standing stones, kept empty in the middle.

import { mulberry32, scatterPositions } from './terrain.js';

const EYE = 1.7;

// Clearing reserved for the FIRST GATE (M6). Stone circle at (20, 14)
// in the Ruined Spire zone; the middle stays empty for the gate.
export const GATE_SITE = { x: 20, z: 14, radius: 7 };

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.1 }, opts || {}));
}
function glow(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.9 : opacity });
}
function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}
function cyl(rt, rb, h, mat, seg) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
}

// Broken tower: stacked dark stone cylinders, top segment snapped off
// and leaning, with a weak blinking beacon on the stump.
function brokenTower(rng, hgt) {
  const g = new THREE.Group();
  const stone = std(0x4a4458, { roughness: 0.9 });
  const dark = std(0x35303f, { roughness: 0.95 });
  const base = cyl(3.4, 4.2, hgt * 0.45, stone, 10);
  base.position.y = hgt * 0.225;
  g.add(base);
  const mid = cyl(2.6, 3.2, hgt * 0.35, dark, 10);
  mid.position.y = hgt * 0.45 + hgt * 0.175;
  mid.rotation.z = 0.05;
  g.add(mid);
  // Snapped top: a short chunk leaning hard, like it fell mid-fall.
  const top = cyl(2.0, 2.5, hgt * 0.22, stone, 10);
  top.position.set(1.6, hgt * 0.85, 0.6);
  top.rotation.z = -0.55;
  g.add(top);
  // Jagged rim: small shards around the break line.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.5 + rng() * 0.4, 1.6 + rng() * 1.4, 5),
      std(0x2a2531, { roughness: 0.95 }));
    shard.position.set(Math.cos(a) * 2.4, hgt * 0.8, Math.sin(a) * 2.4);
    shard.rotation.z = (rng() - 0.5) * 0.6;
    g.add(shard);
  }
  // Weak beacon on the stump: pale violet glow, the "signal nobody
  // can explain" from the zone briefing.
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), glow(0xb388ff, 1));
  beacon.position.set(0.4, hgt * 0.82, 0.2);
  g.add(beacon);
  const beaconLight = new THREE.PointLight(0xb388ff, 1.0, 34);
  beaconLight.position.set(0.4, hgt * 0.85, 0.2);
  g.add(beaconLight);
  return g;
}

// Broken column: short cylinder, tilted, sometimes with a fallen
// capital block beside it.
function brokenColumn(rng, hgt) {
  const g = new THREE.Group();
  const stone = std(0x3f3a4a, { roughness: 0.95 });
  const col = cyl(0.7, 0.9, hgt, stone, 8);
  col.position.y = hgt / 2;
  col.rotation.z = (rng() - 0.5) * 0.35;
  col.rotation.x = (rng() - 0.5) * 0.25;
  g.add(col);
  if (rng() > 0.45) {
    const cap = box(1.8, 0.7, 1.8, std(0x35303f, { roughness: 0.95 }));
    cap.position.set(1.6 + rng(), 0.35, (rng() - 0.5) * 1.5);
    cap.rotation.y = rng() * 3;
    g.add(cap);
  }
  return g;
}

// Fallen wall slab: long box lying at a tilt, half sunk.
function fallenSlab(rng) {
  const m = box(5 + rng() * 3, 0.8, 2.2, std(0x39343f, { roughness: 0.95 }));
  m.rotation.y = rng() * Math.PI;
  m.rotation.z = (rng() - 0.5) * 0.15;
  return m;
}

// Glow plant: thin dark stem with emissive glowing bulbs. The main
// focal-point flora of Hollowveil: green or violet, clearly lit.
function glowPlant(color, s, rng) {
  const g = new THREE.Group();
  const stem = cyl(0.06 * s, 0.1 * s, 1.4 * s, std(0x1c2a1c, { roughness: 0.9 }), 6);
  stem.position.y = 0.7 * s;
  stem.rotation.z = (rng() - 0.5) * 0.4;
  g.add(stem);
  const bulbs = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < bulbs; i++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry((0.28 + rng() * 0.18) * s, 10, 8),
      new THREE.MeshBasicMaterial({ color }));
    bulb.position.set((rng() - 0.5) * 0.7 * s, (1.3 + rng() * 0.7) * s, (rng() - 0.5) * 0.7 * s);
    g.add(bulb);
  }
  return g;
}

// Glow mushroom cluster: short stems with wide glowing caps.
function glowShroom(color, s) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const stem = cyl(0.12 * s, 0.16 * s, 0.6 * s, std(0xd8d2c0, { roughness: 0.8 }), 8);
    stem.position.set((i - 1) * 0.45 * s, 0.3 * s, (i % 2 ? 0.3 : -0.2) * s);
    g.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color }));
    cap.position.set((i - 1) * 0.45 * s, 0.6 * s, (i % 2 ? 0.3 : -0.2) * s);
    g.add(cap);
  }
  return g;
}

// Distant silhouette ring: very dark tall thin shapes at the horizon,
// barely readable through the fog, so the world feels bigger.
function silhouettes(rng, radius, count) {
  const g = new THREE.Group();
  const mat = std(0x14101e, { roughness: 1 });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.25;
    const hgt = 18 + rng() * 26;
    const w = 2 + rng() * 2.5;
    const t = cyl(w * 0.4, w, hgt, mat, 6);
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    t.position.set(x, hgt / 2 - 2, z);
    t.rotation.z = (rng() - 0.5) * 0.12;
    g.add(t);
  }
  return g;
}

// Mist sheets: large flat translucent planes hovering just above the
// ground, a cheap visible fog layer that drifts with the eye.
function mistSheets(g, rng, h, count, color) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = 8 + rng() * 34;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(18 + rng() * 14, 10 + rng() * 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
    );
    // Tilted off horizontal so the sheet catches the eye from ground
    // level instead of vanishing edge-on.
    sheet.rotation.x = -Math.PI / 2 + 0.28;
    sheet.rotation.z = rng() * Math.PI;
    sheet.position.set(x, h(x, z) + 1.2 + rng() * 1.2, z);
    g.add(sheet);
  }
}

// THE FIRST GATE (M6 teaser). Two dark stone pillars and a broken
// lintel frame a dim portal disc that is not fully open: low opacity,
// slow flicker, green inner ring, violet outer ring, three small
// rune shards orbiting it. The design follows the reference recipe:
// Stargate ring shape, Elden Ring Gate of Divinity twin pillars
// with light between them, Outer Wilds ancient stone plus glow.
// It stands inside the existing stone circle, the rune ring on the
// ground (radius 3.2-3.7) already marks its footprint, so no stone
// or scatter position is moved.
function buildFirstGate(h) {
  const g = new THREE.Group();
  const stone = std(0x3a3444, { roughness: 0.95 });
  const dark = std(0x2a2531, { roughness: 0.95 });
  for (const s of [-1, 1]) {
    const pillar = box(1.4, 7.4, 1.4, stone);
    pillar.position.set(s * 3.1, 3.5, 0);
    pillar.rotation.z = -s * 0.06;
    g.add(pillar);
    const cap = box(1.7, 0.7, 1.7, dark);
    cap.position.set(s * 3.1, 7.4, 0);
    cap.rotation.z = -s * 0.06;
    g.add(cap);
    // Carved rune slab on the inner face of each pillar.
    const rune = box(0.12, 1.8, 0.5, glow(0x7be495, 0.75));
    rune.position.set(s * 2.35, 3.4, 0);
    g.add(rune);
  }
  // Lintel across the top, slightly cracked in the middle.
  const lintel = box(8.4, 1.1, 1.5, stone);
  lintel.position.y = 7.9;
  lintel.rotation.z = 0.03;
  g.add(lintel);
  const lintelCrack = box(0.5, 1.2, 1.6, dark);
  lintelCrack.position.set(0.4, 7.9, 0);
  lintelCrack.rotation.z = 0.25;
  g.add(lintelCrack);
  // Portal disc: dim, not fully open, flickers slowly.
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 40),
    new THREE.MeshBasicMaterial({ color: 0x7be495, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
  );
  portal.position.y = 3.4;
  g.add(portal);
  const portalCore = new THREE.Mesh(
    new THREE.CircleGeometry(1.2, 32),
    new THREE.MeshBasicMaterial({ color: 0xb388ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
  );
  portalCore.position.set(0, 3.4, 0.05);
  g.add(portalCore);
  // Glowing rings framing the portal.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.12, 8, 48), glow(0x7be495, 0.95));
  ring.position.y = 3.4;
  g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.07, 8, 48), glow(0xb388ff, 0.55));
  ring2.position.y = 3.4;
  g.add(ring2);
  // M7 gate beacon: a tall thin beam of green light rising from the
  // portal, so the gate can be found from the spawn 26m away through
  // the fog instead of only by walking into it. Two nested cylinders
  // (wide faint + narrow bright) read as a light pillar, matching the
  // glowfen pillar style.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 1.4, 34, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7be495, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  beam.position.y = 17;
  g.add(beam);
  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.35, 34, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xb8ffc9, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  beamCore.position.y = 17;
  g.add(beamCore);
  // Soft green glow on the ground inside the rune ring.
  const groundGlow = new THREE.Mesh(new THREE.CircleGeometry(3.0, 36),
    new THREE.MeshBasicMaterial({ color: 0x7be495, transparent: true, opacity: 0.18, depthWrite: false }));
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.16;
  g.add(groundGlow);
  // Three small rune shards orbiting the portal.
  const shards = [];
  for (let i = 0; i < 3; i++) {
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28),
      new THREE.MeshBasicMaterial({ color: i === 1 ? 0xb388ff : 0x7be495 })
    );
    g.add(shard);
    shards.push(shard);
  }
  const gateLight = new THREE.PointLight(0x7be495, 1.8, 36);
  gateLight.position.set(0, 3.5, 1.5);
  g.add(gateLight);
  g.position.set(GATE_SITE.x, h(GATE_SITE.x, GATE_SITE.z), GATE_SITE.z);
  g.userData.tick = (t) => {
    // Slow breathing flicker: the gate is dormant, not dead.
    portal.material.opacity = 0.26 + 0.08 * Math.sin(t * 0.9);
    portalCore.material.opacity = 0.2 + 0.08 * Math.sin(t * 0.9 + 1.3);
    beam.material.opacity = 0.16 + 0.06 * Math.sin(t * 0.9 + 0.6);
    ring2.rotation.z = t * 0.12;
    for (let i = 0; i < shards.length; i++) {
      const a = t * 0.25 + (i / 3) * Math.PI * 2;
      shards[i].position.set(Math.cos(a) * 3.4, 3.4 + 0.7 * Math.sin(t * 0.7 + i * 2.1), Math.sin(a) * 3.4);
      shards[i].rotation.y = t * 0.6 + i;
    }
  };
  return g;
}

// Ring of ancient standing stones with an EMPTY middle: the FIRST GATE
// site for M6. Stones lean at odd angles; one carries a faint rune glow.
function stoneCircle(x, z, h, rng) {
  const g = new THREE.Group();
  const stone = std(0x4d4757, { roughness: 0.95 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sx = Math.cos(a) * GATE_SITE.radius;
    const sz = Math.sin(a) * GATE_SITE.radius;
    const st = box(1.1, 3.4 + rng() * 1.2, 0.7, stone);
    st.position.set(sx, h(x + sx, z + sz) + 1.7, sz);
    st.rotation.y = -a + (rng() - 0.5) * 0.3;
    st.rotation.z = (rng() - 0.5) * 0.22;
    g.add(st);
  }
  // Faint rune ring on the ground, marking the gate footprint.
  const rune = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.7, 40),
    glow(0x7be495, 0.5));
  rune.rotation.x = -Math.PI / 2;
  rune.position.set(0, h(x, z) + 0.12, 0);
  g.add(rune);
  const runeLight = new THREE.PointLight(0x7be495, 0.5, 22);
  runeLight.position.set(0, 2, 0);
  g.add(runeLight);
  g.position.set(x, 0, z);
  return g;
}

// Glowing fen pool: violet disc with a rim and a light above it.
function fenPool(x, z, h, r, color) {
  const g = new THREE.Group();
  const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.12, 0);
  g.add(pool);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 8, 36), glow(color, 0.8));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.15;
  g.add(rim);
  const light = new THREE.PointLight(color, 0.8, 24);
  light.position.y = 2.5;
  g.add(light);
  g.position.set(x, h(x, z), z);
  return g;
}

// M12b enrichment (from the user references): giant blue mushrooms,
// a glowing pink lattice dome, floating islands, and a gothic ruin
// arch. The gothic reference is a floating purple rock island with a
// pink-windowed castle; the terrain reference is magenta rock with
// giant spotted mushrooms and purple glow flora. Additions sit in
// empty ground, never on the FIRST GATE site or the spawn sightline.

// Giant blue mushroom: tall pale stem, huge glowing blue cap with
// white dots. The reference mushroom, scaled to a landmark.
function giantBlueMushroom(rng, s) {
  const g = new THREE.Group();
  const stem = cyl(0.5 * s, 0.8 * s, 4.5 * s, std(0xd8d2e8, { roughness: 0.8 }), 12);
  stem.position.y = 2.25 * s;
  g.add(stem);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(3.2 * s, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2f7fe0, roughness: 0.35, emissive: 0x2f7fe0, emissiveIntensity: 0.35 })
  );
  cap.scale.y = 0.62;
  cap.position.y = 4.5 * s;
  g.add(cap);
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.8 + rng() * 1.8;
    const dot = new THREE.Mesh(new THREE.SphereGeometry((0.28 + rng() * 0.2) * s, 10, 8),
      std(0xffffff, { roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.2 }));
    const dx = Math.cos(a) * r * s, dz = Math.sin(a) * r * s;
    const dy = 4.5 * s + Math.sqrt(Math.max(0, (3.2 * s) * (3.2 * s) - dx * dx - dz * dz)) * 0.62 * 0.9;
    dot.position.set(dx, dy, dz);
    dot.scale.y = 0.5;
    g.add(dot);
  }
  const light = new THREE.PointLight(0x2f7fe0, 0.8, 26);
  light.position.set(0, 3.5 * s, 0);
  g.add(light);
  return g;
}

// Pink lattice dome: a wireframe hemisphere glowing pink over a dark
// base ring, with a soft inner glow. The reference lattice dome.
function latticeDome(r) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff8fb3, wireframe: true, transparent: true, opacity: 0.75 })
  );
  dome.position.y = 0;
  g.add(dome);
  const inner = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.92, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff8fb3, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })
  );
  g.add(inner);
  const base = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 8, 36), glow(0xff8fb3, 0.9));
  base.rotation.x = Math.PI / 2;
  base.position.y = 0.15;
  g.add(base);
  const light = new THREE.PointLight(0xff8fb3, 1.0, 30);
  light.position.y = r * 0.5;
  g.add(light);
  return g;
}

// Floating island: an inverted rock cone with a grassy top and small
// glow plants, hovering high in the sky. From the reference floating
// islands and the master board Floating Islands biome.
function floatingIsland(rng, s) {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.ConeGeometry(3.2 * s, 5 * s, 7),
    std(0x4a3a6a, { roughness: 0.95, flatShading: true }));
  rock.rotation.x = Math.PI;
  rock.position.y = -2.5 * s;
  g.add(rock);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(3.4 * s, 3.0 * s, 0.7 * s, 10),
    std(0x3a5a3a, { roughness: 0.9 }));
  top.position.y = 0.35 * s;
  g.add(top);
  for (let i = 0; i < 3; i++) {
    const p = glowPlant(i % 2 ? 0xb388ff : 0x7be495, 0.7 * s, rng);
    p.position.set((rng() - 0.5) * 4 * s, 0.7 * s, (rng() - 0.5) * 4 * s);
    g.add(p);
  }
  const light = new THREE.PointLight(0xb388ff, 0.5, 16);
  light.position.y = 1.5 * s;
  g.add(light);
  return g;
}

// Gothic ruin arch: two pointed towers joined by a broken pointed
// arch, dark stone with pink glowing windows. The castle silhouette
// from the Hollowveil floating-island reference.
function gothicArch() {
  const g = new THREE.Group();
  const stone = std(0x3a3348, { roughness: 0.95 });
  for (const s of [-1, 1]) {
    const tower = box(2.2, 9, 2.2, stone);
    tower.position.set(s * 4.2, 4.5, 0);
    g.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.2, 4), std(0x2a2531, { roughness: 0.95 }));
    spire.position.set(s * 4.2, 11.1, 0);
    spire.rotation.y = Math.PI / 4;
    g.add(spire);
    // Pink glowing window slits up the tower.
    for (const wy of [2.5, 5, 7.2]) {
      const win = box(0.5, 1.1, 0.1, glow(0xff8fb3, 0.95));
      win.position.set(s * 4.2, wy, 1.15);
      g.add(win);
    }
  }
  // Pointed arch: two slabs leaning together to a peak.
  for (const s of [-1, 1]) {
    const slab = box(4.6, 1.1, 1.6, stone);
    slab.position.set(s * 2.1, 9.6, 0);
    slab.rotation.z = s * 0.55;
    g.add(slab);
  }
  const key = box(0.9, 1.4, 1.8, std(0x2a2531, { roughness: 0.95 }));
  key.position.set(0, 11.2, 0);
  g.add(key);
  return g;
}

// Mysterious light pillar: tall translucent beam, the glowfen focal point.
function lightPillar(x, z, h, color) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 1.6, 26, 12, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 13;
  g.add(beam);
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.4, 26, 8, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })
  );
  core.position.y = 13;
  g.add(core);
  const light = new THREE.PointLight(color, 1.1, 40);
  light.position.y = 4;
  g.add(light);
  g.position.set(x, h(x, z), z);
  return g;
}

// --- Ruined Spire: broken signal tower, fallen columns, stone circle
// (FIRST GATE site), sparse glow plants. Spawn (-5, 6) faces the tower
// at (0, -28): far enough that the broken top and the beacon read in
// the first view instead of a plain silo filling the frame.
function buildSpire(terrain) {
  const rng = mulberry32(6303);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  const tower = brokenTower(rng, 22);
  tower.position.set(0, h(0, -28), -28);
  g.add(tower);

  // Broken columns scattered around the tower base.
  const cols = scatterPositions(rng, 10, {
    minR: 10, maxR: 40,
    avoid: [{ x: 0, z: -28, r: 8 }, { x: -5, z: 6, r: 5 }, { x: GATE_SITE.x, z: GATE_SITE.z, r: GATE_SITE.radius + 3 }],
    minGap: 5,
  });
  for (const s of cols) {
    const c = brokenColumn(rng, 3 + rng() * 4);
    c.position.set(s.x, h(s.x, s.z), s.z);
    c.rotation.y = s.rot;
    g.add(c);
  }

  // Fallen wall slabs near the tower.
  for (const [x, z] of [[-8, -22], [9, -32], [-14, -34], [6, -18]]) {
    const slab = fallenSlab(rng);
    slab.position.set(x, h(x, z) + 0.4, z);
    g.add(slab);
  }

  // Near-field ruins so the foreground is not empty ground: a few
  // columns and glow plants within a short walk of the spawn.
  for (const [x, z] of [[-12, 0], [3, 14], [-14, -4]]) {
    const c = brokenColumn(rng, 3.5 + rng() * 2);
    c.position.set(x, h(x, z), z);
    c.rotation.y = rng() * 3;
    g.add(c);
  }
  for (const [x, z] of [[-9, 1], [1, 11], [-2, -3]]) {
    const p = glowPlant(0x7be495, 0.65, rng);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }
  // More near-field foreground around the spawn (-5, 6): small glow
  // mushrooms and dark rubble stones, low and out of the sightline,
  // so the bottom of the first frame is not bare ground.
  for (const [x, z, col] of [[-3, 10, 0x7be495], [-8, 2, 0xb388ff], [1, -2, 0x7be495]]) {
    const sh = glowShroom(col, 0.6);
    sh.position.set(x, h(x, z), z);
    g.add(sh);
  }
  for (const [x, z] of [[0, 3], [-10, 7], [3, 0]]) {
    const rock = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), std(0x2a2531, { roughness: 0.95 }));
    rock.scale.y = 0.6;
    rock.position.set(x, h(x, z) + 0.25, z);
    g.add(rock);
  }

  // FIRST GATE site: stone circle, middle left empty for M6.
  g.add(stoneCircle(GATE_SITE.x, GATE_SITE.z, h, rng));

  // THE FIRST GATE itself, standing in the middle of the circle.
  const gate = buildFirstGate(h);
  g.add(gate);
  g.userData.tick = (t, dt) => { if (gate.userData.tick) gate.userData.tick(t, dt); };

  // Sparse glow plants, mostly green, a few violet.
  const plants = scatterPositions(rng, 22, {
    minR: 6, maxR: 48,
    avoid: [{ x: 0, z: -18, r: 8 }, { x: -5, z: 6, r: 5 }, { x: GATE_SITE.x, z: GATE_SITE.z, r: GATE_SITE.radius + 2 }],
    minGap: 3.5,
  });
  for (let i = 0; i < plants.length; i++) {
    const s = plants[i];
    const p = glowPlant(i % 4 === 0 ? 0xb388ff : 0x7be495, s.s, rng);
    p.position.set(s.x, h(s.x, s.z), s.z);
    g.add(p);
  }

  // A few glow mushrooms near the broken columns.
  for (const [x, z] of [[-10, -6], [8, -12], [-4, 16]]) {
    const sh = glowShroom(0x7be495, 1.2);
    sh.position.set(x, h(x, z), z);
    g.add(sh);
  }

  mistSheets(g, rng, h, 7, 0x8fa8c8);
  g.add(silhouettes(rng, 74, 12));

  // M12b: one giant blue mushroom on empty ground west of the spawn,
  // and two floating islands high in the sky, clear of the gate and
  // the tower sightline.
  const bigShroom = giantBlueMushroom(rng, 1.1);
  bigShroom.position.set(-24, h(-24, 18), 18);
  g.add(bigShroom);
  for (const [x, z, y, s] of [[-30, -14, 13, 1.0], [28, -6, 15, 1.2]]) {
    const isle = floatingIsland(rng, s);
    isle.position.set(x, h(x, z) + y, z);
    g.add(isle);
  }

  // Warm firelight focal point: a small camp glow among the ruins,
  // the warm-vs-teal contrast from the reference art.
  const fire = new THREE.PointLight(0xff9a3d, 1.0, 26);
  fire.position.set(-8, h(-8, -10) + 1.5, -10);
  g.add(fire);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glow(0xff9a3d, 1));
  ember.position.set(-8, h(-8, -10) + 0.6, -10);
  g.add(ember);
  return g;
}

// --- Glowfen Hollow: foggy basin, glowing pools, dense glow flora,
// light pillar. Spawn (7, -4) faces the pools at (0, -16).
function buildGlowfen(terrain) {
  const rng = mulberry32(8804);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  // Light pillar focal point behind the pools.
  g.add(lightPillar(0, -26, h, 0xb388ff));

  // Fen pools: violet and green.
  g.add(fenPool(-8, -14, h, 3.4, 0x9b7fd4));
  g.add(fenPool(6, -18, h, 2.6, 0x7be495));
  g.add(fenPool(-2, 4, h, 2.2, 0x9b7fd4));
  g.add(fenPool(14, -6, h, 2.8, 0x55d9e8));
  // One more pool just behind the spawn so the foreground is not bare.
  g.add(fenPool(2, 7, h, 1.8, 0xb388ff));

  // Near-spawn glow cluster, inside the scatter clear radius.
  for (const [x, z, col] of [[12, 2, 0x7be495], [3, 0, 0xb388ff], [11, -1, 0x55d9e8]]) {
    const p = glowPlant(col, 1.2, rng);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }
  // More near-field foreground around the spawn (7, -4): small plants
  // and one mushroom, low and close, so the bottom of the first frame
  // is not bare ground.
  for (const [x, z, col] of [[10, 0, 0x7be495], [4, -1, 0xb388ff], [9, -8, 0x55d9e8], [3, -8, 0x7be495]]) {
    const p = glowPlant(col, 0.8, rng);
    p.position.set(x, h(x, z), z);
    g.add(p);
  }
  const nearShroom = glowShroom(0x9b7fd4, 0.9);
  nearShroom.position.set(5, h(5, -9), -9);
  g.add(nearShroom);

  // Dense glow flora: the densest planting on the planet.
  const plants = scatterPositions(rng, 70, {
    minR: 4, maxR: 50,
    avoid: [{ x: 7, z: -4, r: 5 }, { x: -8, z: -14, r: 4.5 }, { x: 6, z: -18, r: 4 }, { x: 0, z: -26, r: 4 }],
    minGap: 2.6,
  });
  for (let i = 0; i < plants.length; i++) {
    const s = plants[i];
    const col = i % 3 === 0 ? 0xb388ff : (i % 3 === 1 ? 0x7be495 : 0x55d9e8);
    const p = glowPlant(col, s.s, rng);
    p.position.set(s.x, h(s.x, s.z), s.z);
    g.add(p);
  }

  // Glow mushroom clusters around the pools.
  for (const [x, z, col] of [[-12, -10, 0x9b7fd4], [10, -14, 0x7be495], [-5, 8, 0x55d9e8], [16, -2, 0xb388ff]]) {
    const sh = glowShroom(col, 1.4);
    sh.position.set(x, h(x, z), z);
    g.add(sh);
  }

  // A few broken columns, half-sunk in the fen, fewer than the spire.
  const cols = scatterPositions(rng, 5, {
    minR: 16, maxR: 44,
    avoid: [{ x: 7, z: -4, r: 5 }, { x: 0, z: -26, r: 5 }],
    minGap: 6,
  });
  for (const s of cols) {
    const c = brokenColumn(rng, 2.5 + rng() * 2.5);
    c.position.set(s.x, h(s.x, s.z) - 0.3, s.z);
    c.rotation.y = s.rot;
    g.add(c);
  }

  mistSheets(g, rng, h, 9, 0x7fb8a0);
  g.add(silhouettes(rng, 78, 9));

  // M12b enrichment: pink lattice dome, giant blue mushrooms, a
  // gothic ruin arch, and floating islands, all on empty ground clear
  // of the pools, the pillar, and the spawn sightline.
  const dome = latticeDome(4.5);
  dome.position.set(-20, h(-20, -30), -30);
  g.add(dome);
  for (const [x, z, s] of [[18, -20, 1.0], [-16, 8, 1.2]]) {
    const shroom = giantBlueMushroom(rng, s);
    shroom.position.set(x, h(x, z), z);
    g.add(shroom);
  }
  const arch = gothicArch();
  arch.position.set(24, h(24, 6), 6);
  arch.rotation.y = -0.7;
  g.add(arch);
  for (const [x, z, y, s] of [[-12, -34, 12, 1.0], [16, -32, 14, 1.1], [-28, -8, 11, 0.9]]) {
    const isle = floatingIsland(rng, s);
    isle.position.set(x, h(x, z) + y, z);
    g.add(isle);
  }

  // Soft violet light over the pool cluster.
  const violet = new THREE.PointLight(0x9b7fd4, 0.7, 38);
  violet.position.set(0, 5, -14);
  g.add(violet);
  return g;
}

// Build one Hollowveil zone. terrain is the object returned by
// createTerrain; the zone group sits on top of it.
export function buildHollowZone(zoneId, terrain) {
  if (zoneId === 'glowfen') return buildGlowfen(terrain);
  return buildSpire(terrain);
}

export { EYE };
