// letter.js - Letterverse surface content (M12b). Builds the two
// landing zones on top of the shared terrain from terrain.js.
// Design references (read before building):
// - Alphabetia moodboard panel: a giant stone letter A standing on a
//   grassy hill like a monument, smaller letter blocks scattered
//   around it, floating geometric cubes in a blue sky, ancient stone
//   with warm gold light.
// - USER-PROMPT.md 15.3: massive letter-shaped formations, curved and
//   angular terrain, symbolic structures, floating geometric landmarks,
//   ancient inscriptions. Letters must feel integrated into the
//   landscape, not ordinary text pasted on terrain.
// The recipe: one giant stone A built from real geometry (two slanted
// legs + crossbar + carved rune strip) as the Alpha Plaza landmark,
// standing letter slabs with canvas-carved glyphs, letter blocks as
// terrain furniture, and slowly bobbing floating letter cubes. Stone
// in warm sand/gold tones, never one flat beige sheet. No em dashes
// anywhere.

import { mulberry32, scatterPositions } from './terrain.js';

const EYE = 1.7;

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05 }, opts || {}));
}
function glow(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.9 : opacity });
}
function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

// Canvas texture with one big carved letter on a stone background.
// No network, no font files.
function letterTexture(ch, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bg || '#c9a86a';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(60,40,10,0.5)';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 240);
  g.fillStyle = fg || '#3a2a10';
  g.font = 'bold 180px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 128, 138);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Standing letter slab: a stone block with a carved letter on both
// faces. Height 4-7, slight tilt for an ancient feel.
function letterSlab(ch, hgt, rng) {
  const g = new THREE.Group();
  const w = hgt * 0.62;
  const tex = letterTexture(ch);
  const stone = std(0xc9a86a, { roughness: 0.85 });
  const slab = box(w, hgt, 0.9, stone);
  slab.position.y = hgt / 2;
  g.add(slab);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  for (const s of [1, -1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, hgt * 0.86), faceMat);
    face.position.set(0, hgt / 2, s * 0.47);
    if (s < 0) face.rotation.y = Math.PI;
    g.add(face);
  }
  // Glowing rune strip along the base, so the slab reads at dusk.
  const rune = box(w * 0.8, 0.18, 0.06, glow(0xffd166, 0.8));
  rune.position.set(0, 0.5, 0.48);
  g.add(rune);
  g.rotation.z = (rng() - 0.5) * 0.1;
  g.rotation.y = (rng() - 0.5) * 0.6;
  return g;
}

// Giant letter A monument: two slanted stone legs, a crossbar, a
// carved gold rune strip, and a stone plinth. Real geometry, not a
// texture: the A must read as a building from every angle.
function giantA(rng) {
  const g = new THREE.Group();
  const stone = std(0xd9b878, { roughness: 0.8 });
  const dark = std(0xa8854a, { roughness: 0.85 });
  // Legs: tall boxes leaning toward each other.
  for (const s of [-1, 1]) {
    const leg = box(2.2, 15, 2.4, stone);
    leg.position.set(s * 3.4, 7.5, 0);
    leg.rotation.z = -s * 0.32;
    g.add(leg);
    // Foot plinth under each leg.
    const foot = box(3.2, 1.0, 3.4, dark);
    foot.position.set(s * 5.6, 0.5, 0);
    g.add(foot);
  }
  // Crossbar between the legs.
  const bar = box(7.6, 1.8, 2.0, stone);
  bar.position.set(0, 6.2, 0);
  g.add(bar);
  // Apex cap stone.
  const apex = box(2.6, 1.6, 2.6, dark);
  apex.position.set(0, 14.6, 0);
  apex.rotation.z = 0.05;
  g.add(apex);
  // Gold rune strip down the front face of the crossbar.
  const rune = box(6.4, 0.5, 0.12, glow(0xffd166, 0.95));
  rune.position.set(0, 6.2, 1.06);
  g.add(rune);
  // Carved A glyph plaque on the plinth front.
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({ map: letterTexture('A', '#3a2a10', '#ffd166') })
  );
  plaque.position.set(0, 2.6, 1.28);
  g.add(plaque);
  // Warm light washing the monument.
  const warm = new THREE.PointLight(0xffd166, 1.0, 40);
  warm.position.set(0, 8, 8);
  g.add(warm);
  return g;
}

// Letter block: a cube with a carved letter on all sides, sized like
// a boulder the player can walk around. Used as terrain furniture.
function letterBlock(ch, size) {
  const tex = letterTexture(ch, '#b98f4e', '#2e2110');
  const mats = [];
  for (let i = 0; i < 6; i++) mats.push(new THREE.MeshBasicMaterial({ map: tex }));
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats);
  return m;
}

// Floating letter cube: small cube with a letter, bobbing slowly.
// The group tick animates all of them via userData.floaters.
function floatingLetter(ch, size, rng) {
  const tex = letterTexture(ch, '#2e4a6a', '#bfefff');
  const mats = [];
  for (let i = 0; i < 6; i++) mats.push(new THREE.MeshBasicMaterial({ map: tex }));
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats);
  m.rotation.y = rng() * Math.PI;
  return m;
}

// Stone arch made of two letter slabs and a lintel block, a gateway
// the player walks under.
function letterArch(ch1, ch2, rng) {
  const g = new THREE.Group();
  const left = letterSlab(ch1, 6, rng);
  left.position.set(-3.4, 0, 0);
  g.add(left);
  const right = letterSlab(ch2, 6, rng);
  right.position.set(3.4, 0, 0);
  g.add(right);
  const lintel = letterBlock('A', 2.2);
  lintel.position.set(0, 7.0, 0);
  g.add(lintel);
  return g;
}

// --- Alpha Plaza: giant A monument, letter slabs, letter blocks,
// floating cubes. Spawn (0, 8) faces the giant A at (0, -22).
function buildAlpha(terrain) {
  const rng = mulberry32(9201);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  const monument = giantA(rng);
  monument.position.set(0, h(0, -22), -22);
  g.add(monument);

  // Letter slabs flanking the approach, spelling the first letters.
  const slabLetters = ['B', 'C', 'D', 'E'];
  const slabSpots = [[-10, -12], [10, -12], [-14, -2], [14, -2]];
  for (let i = 0; i < slabSpots.length; i++) {
    const [x, z] = slabSpots[i];
    const slab = letterSlab(slabLetters[i], 4.5 + rng() * 1.5, rng);
    slab.position.set(x, h(x, z), z);
    g.add(slab);
  }

  // Letter blocks as terrain furniture near the spawn, so the
  // foreground is not bare ground.
  for (const [x, z, ch, s] of [[-4, 12, 'F', 1.6], [5, 13, 'G', 1.3], [-7, 4, 'H', 1.1], [7, 3, 'I', 1.4]]) {
    const b = letterBlock(ch, s);
    b.position.set(x, h(x, z) + s / 2, z);
    b.rotation.y = rng() * 3;
    g.add(b);
  }

  // Floating letter cubes above the plaza, bobbing in the tick.
  const floaters = [];
  const floatSpots = [[-8, -18, 'J', 1.2], [8, -18, 'K', 1.0], [0, -30, 'L', 1.4], [-16, -8, 'M', 0.9], [16, -8, 'N', 1.1]];
  for (const [x, z, ch, s] of floatSpots) {
    const f = floatingLetter(ch, s, rng);
    f.position.set(x, h(x, z) + 6 + rng() * 2, z);
    g.add(f);
    floaters.push({ mesh: f, baseY: f.position.y, phase: rng() * Math.PI * 2, spin: 0.1 + rng() * 0.15 });
  }

  // More letter blocks scattered across the field.
  const blocks = scatterPositions(rng, 12, {
    minR: 14, maxR: 48,
    avoid: [{ x: 0, z: -22, r: 10 }, { x: 0, z: 8, r: 6 }],
    minGap: 5,
  });
  const alpha = 'OPQRSTUVWXYZ';
  for (let i = 0; i < blocks.length; i++) {
    const s = blocks[i];
    const b = letterBlock(alpha[i % alpha.length], 1.2 + rng() * 1.2);
    b.position.set(s.x, h(s.x, s.z) + 0.8, s.z);
    b.rotation.y = s.rot;
    g.add(b);
  }

  // A stone arch gateway on the east side.
  const arch = letterArch('S', 'T', rng);
  arch.position.set(22, h(22, 4), 4);
  arch.rotation.y = -0.4;
  g.add(arch);

  const sun = new THREE.PointLight(0xffd166, 0.8, 44);
  sun.position.set(0, 9, -20);
  g.add(sun);
  g.userData.tick = (t) => {
    for (const f of floaters) {
      f.mesh.position.y = f.baseY + 0.6 * Math.sin(t * 0.6 + f.phase);
      f.mesh.rotation.y += f.spin * 0.016;
    }
  };
  return g;
}

// --- Glyph Fields: open field of standing letter slabs, arches, and
// floating cubes. Spawn (6, -8) faces the slab circle at (0, -22).
function buildGlyph(terrain) {
  const rng = mulberry32(9202);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  // A ring of tall slabs as the field landmark.
  const ringLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  for (let i = 0; i < ringLetters.length; i++) {
    const a = (i / ringLetters.length) * Math.PI * 2;
    const x = Math.cos(a) * 12, z = -22 + Math.sin(a) * 12;
    const slab = letterSlab(ringLetters[i], 5 + rng() * 2, rng);
    slab.position.set(x, h(x, z), z);
    slab.rotation.y = -a + Math.PI / 2;
    g.add(slab);
  }
  // Gold glow in the middle of the ring.
  const ringGlow = new THREE.Mesh(new THREE.CircleGeometry(4, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.22, depthWrite: false }));
  ringGlow.rotation.x = -Math.PI / 2;
  ringGlow.position.set(0, h(0, -22) + 0.14, -22);
  g.add(ringGlow);
  const ringLight = new THREE.PointLight(0xffd166, 0.9, 30);
  ringLight.position.set(0, h(0, -22) + 3, -22);
  g.add(ringLight);

  // Two arches marking the field entrances.
  const arch1 = letterArch('U', 'V', rng);
  arch1.position.set(-20, h(-20, -6), -6);
  arch1.rotation.y = 0.5;
  g.add(arch1);
  const arch2 = letterArch('W', 'X', rng);
  arch2.position.set(20, h(20, -14), -14);
  arch2.rotation.y = -0.6;
  g.add(arch2);

  // Near-field letter blocks around the spawn (6, -8).
  for (const [x, z, ch, s] of [[1, -2, 'Y', 1.5], [11, -3, 'Z', 1.2], [2, -13, 'Q', 1.1], [10, -13, 'R', 1.3]]) {
    const b = letterBlock(ch, s);
    b.position.set(x, h(x, z) + s / 2, z);
    b.rotation.y = rng() * 3;
    g.add(b);
  }

  // Dense slab field across the rest of the map.
  const slabs = scatterPositions(rng, 14, {
    minR: 16, maxR: 50,
    avoid: [{ x: 6, z: -8, r: 6 }, { x: 0, z: -22, r: 14 }, { x: -20, z: -6, r: 6 }, { x: 20, z: -14, r: 6 }],
    minGap: 5,
  });
  const alpha = 'ABCDEFGHIJKLMNOP';
  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    const slab = letterSlab(alpha[i % alpha.length], 3.5 + rng() * 2.5, rng);
    slab.position.set(s.x, h(s.x, s.z), s.z);
    g.add(slab);
  }

  // Floating letter cubes over the field.
  const floaters = [];
  const floatSpots = [[-10, -30, 'S', 1.2], [12, -30, 'T', 1.0], [-24, -20, 'U', 1.3], [24, -24, 'V', 0.9], [0, -38, 'W', 1.2]];
  for (const [x, z, ch, s] of floatSpots) {
    const f = floatingLetter(ch, s, rng);
    f.position.set(x, h(x, z) + 7 + rng() * 2, z);
    g.add(f);
    floaters.push({ mesh: f, baseY: f.position.y, phase: rng() * Math.PI * 2, spin: 0.1 + rng() * 0.15 });
  }

  const sun = new THREE.PointLight(0x9fe8ff, 0.6, 44);
  sun.position.set(0, 9, -22);
  g.add(sun);
  g.userData.tick = (t) => {
    for (const f of floaters) {
      f.mesh.position.y = f.baseY + 0.6 * Math.sin(t * 0.6 + f.phase);
      f.mesh.rotation.y += f.spin * 0.016;
    }
  };
  return g;
}

// Build one Letterverse zone. terrain is the object returned by
// createTerrain; the zone group sits on top of it.
export function buildLetterZone(zoneId, terrain) {
  if (zoneId === 'glyph') return buildGlyph(terrain);
  return buildAlpha(terrain);
}

export { EYE };
