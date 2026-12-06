// toon.js - Toonworld surface content (M12b). Builds the two landing
// zones on top of the shared terrain from terrain.js.
// Design references (read before building):
// - Toonworld screenshot (user, 6 Dec): floating island village, giant
//   orange mushroom house with white dots, round blue trees, a river
//   winding between grassy tiers, red mushroom folk, bright saturated
//   cartoon colors, soft rounded shapes everywhere.
// - Cartunia moodboard panel: colorful cartoon village, red windmill,
//   round cottages, a dirt path, blue sky, oversized flowers.
// - Master board section 3 (Floating Islands) + section 6 (props):
//   tiered floating isles, chunky props, strong color contrast.
// The recipe: saturated green rolling ground (never one flat sheet),
// giant mushroom houses as the village landmark, round lollipop-style
// trees in blue/green/pink, a winding blue river, a working windmill
// with turning blades, a rainbow bridge, and oversized flowers as
// foreground. No em dashes anywhere.

import { mulberry32, scatterPositions } from './terrain.js';

const EYE = 1.7;

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.65, metalness: 0.05 }, opts || {}));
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
  g.fillStyle = bg || '#1d3a24';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg || '#ffe9a8';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg || '#ffe9a8';
  g.font = 'bold 64px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
}

// Giant mushroom house: stone cottage base, huge orange cap with white
// dots, arched wooden door, round windows, red plank steps. The
// Toonworld landmark, straight from the reference screenshot.
// M14b: the old base was a short wide near-white cylinder that read
// as a floating white box under the cap. Now the stem is slimmer and
// taller with a warm cream color, a darker warm base band that grounds
// it, and a collar under the cap so the stem flows into the cap
// instead of ending in a hard white edge.
function mushroomHouse(rng, scale) {
  const s = scale || 1;
  const g = new THREE.Group();
  const stone = std(0xf0d9a8, { roughness: 0.85 });
  const base = cyl(2.0 * s, 2.5 * s, 3.0 * s, stone, 20);
  base.position.y = 1.5 * s;
  g.add(base);
  // Darker warm band at the foot, so the house sits on the ground.
  const foot = cyl(2.55 * s, 2.7 * s, 0.5 * s, std(0xc9a86a, { roughness: 0.9 }), 20);
  foot.position.y = 0.25 * s;
  g.add(foot);
  // Collar where the stem meets the cap: a smooth warm transition.
  const collar = cyl(2.3 * s, 2.0 * s, 0.5 * s, std(0xe8c88f, { roughness: 0.8 }), 20);
  collar.position.y = 2.85 * s;
  g.add(collar);
  // Cap: squashed orange hemisphere, slightly tilted for a cartoon lean.
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(3.6 * s, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    std(0xff7b24, { roughness: 0.45, emissive: 0xff7b24, emissiveIntensity: 0.08 })
  );
  cap.scale.y = 0.75;
  cap.position.y = 3.0 * s;
  cap.rotation.z = 0.05;
  g.add(cap);
  // White dots on the cap.
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.9 + rng() * 2.2;
    const dot = new THREE.Mesh(new THREE.SphereGeometry((0.35 + rng() * 0.25) * s, 10, 8),
      std(0xfff6e8, { roughness: 0.4 }));
    const dx = Math.cos(a) * r * s, dz = Math.sin(a) * r * s;
    const dy = 3.0 * s + Math.sqrt(Math.max(0, (3.6 * s) * (3.6 * s) - dx * dx - dz * dz)) * 0.75 * 0.92;
    dot.position.set(dx, dy, dz);
    dot.scale.y = 0.5;
    g.add(dot);
  }
  // Arched wooden door (box + half cylinder top).
  const door = box(1.4 * s, 1.8 * s, 0.18 * s, std(0x8a5a2e, { roughness: 0.8 }));
  door.position.set(0, 0.9 * s, 2.3 * s);
  g.add(door);
  const doorTop = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * s, 0.7 * s, 0.18 * s, 12, 1, false, 0, Math.PI),
    std(0x8a5a2e, { roughness: 0.8 }));
  doorTop.rotation.x = Math.PI / 2;
  doorTop.rotation.z = Math.PI / 2;
  doorTop.position.set(0, 1.8 * s, 2.3 * s);
  g.add(doorTop);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 8, 8), glow(0xffc857, 1));
  knob.position.set(0.45 * s, 0.9 * s, 2.42 * s);
  g.add(knob);
  // Round windows with warm glow.
  for (const wx of [-1.7, 1.7]) {
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.5 * s, 16), glow(0xffd166, 0.95));
    win.position.set(wx * s, 1.7 * s, 2.3 * s);
    g.add(win);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.5 * s, 0.08 * s, 8, 20), std(0x6b4423, { roughness: 0.8 }));
    frame.position.set(wx * s, 1.7 * s, 2.32 * s);
    g.add(frame);
  }
  // Red plank steps up to the door.
  for (let i = 0; i < 3; i++) {
    const step = box((1.8 - i * 0.25) * s, 0.22 * s, 0.7 * s, std(0xd94f3d, { roughness: 0.8 }));
    step.position.set(0, 0.11 * s + i * 0.22 * s, (2.9 + i * 0.55) * s);
    g.add(step);
  }
  return g;
}

// Small mushroom cottage: same language, one third the size.
// M14b: the old stem was a short wide near-white cylinder (1.1/1.3
// radius, 1.4 tall) that read as a floating white box under the cap.
// Now it is slimmer and taller (0.8/1.05 radius, 1.8 tall), warm cream
// instead of flat white, with a darker foot band and a collar under
// the cap, so it reads as a mushroom stem, not a white block.
function smallMushroomHouse(rng, capColor) {
  const g = new THREE.Group();
  const base = cyl(0.8, 1.05, 1.8, std(0xf6e0b0, { roughness: 0.7 }), 14);
  base.position.y = 0.9;
  g.add(base);
  const foot = cyl(1.1, 1.2, 0.35, std(0xd9b380, { roughness: 0.85 }), 14);
  foot.position.y = 0.18;
  g.add(foot);
  const collar = cyl(1.0, 0.85, 0.35, std(0xe8c88f, { roughness: 0.75 }), 14);
  collar.position.y = 1.65;
  g.add(collar);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    std(capColor, { roughness: 0.45, emissive: capColor, emissiveIntensity: 0.1 })
  );
  cap.scale.y = 0.72;
  cap.position.y = 1.8;
  g.add(cap);
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18 + rng() * 0.1, 8, 6), std(0xffffff, { roughness: 0.4 }));
    dot.position.set(Math.cos(a) * (0.6 + rng() * 0.7), 1.8 + 0.7 + rng() * 0.5, Math.sin(a) * (0.6 + rng() * 0.7));
    dot.scale.y = 0.5;
    g.add(dot);
  }
  const door = box(0.6, 1.0, 0.1, std(0x6b4423, { roughness: 0.8 }));
  door.position.set(0, 0.5, 0.95);
  g.add(door);
  return g;
}

// Round tree: brown trunk + one big glossy ball canopy, blue/green/pink.
// The round trees of the Toonworld reference, not pine cones.
function roundTree(color, s) {
  const g = new THREE.Group();
  const trunk = cyl(0.22 * s, 0.32 * s, 2.2 * s, std(0x7a4a22, { roughness: 0.9 }), 10);
  trunk.position.y = 1.1 * s;
  g.add(trunk);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.9 * s, 18, 14),
    std(color, { roughness: 0.5, emissive: color, emissiveIntensity: 0.1 }));
  canopy.position.y = 3.3 * s;
  g.add(canopy);
  // A smaller satellite ball, so the canopy is not one perfect sphere.
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.9 * s, 14, 10),
    std(color, { roughness: 0.5, emissive: color, emissiveIntensity: 0.1 }));
  puff.position.set(1.3 * s, 2.4 * s, 0.4 * s);
  g.add(puff);
  return g;
}

// Windmill: round stone tower, red conical roof, four red blades on a
// hub. The blade group is returned so the zone tick can spin it.
function windmill() {
  const g = new THREE.Group();
  const tower = cyl(1.6, 2.1, 6.5, std(0xfff2d9, { roughness: 0.7 }), 16);
  tower.position.y = 3.25;
  g.add(tower);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 16), std(0xd94f3d, { roughness: 0.55 }));
  roof.position.y = 7.6;
  g.add(roof);
  const door = box(1.1, 1.7, 0.15, std(0x6b4423, { roughness: 0.8 }));
  door.position.set(0, 0.85, 2.05);
  g.add(door);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), glow(0xffd166, 0.95));
  win.position.set(0, 4.6, 1.95);
  g.add(win);
  // Blade hub on the front face, blades in the XY plane.
  const hub = new THREE.Group();
  hub.position.set(0, 6.4, 2.3);
  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), std(0x6b4423, { roughness: 0.6 }));
  hub.add(hubCap);
  for (let i = 0; i < 4; i++) {
    const blade = box(0.55, 3.0, 0.12, std(0xd94f3d, { roughness: 0.55 }));
    blade.position.y = 1.7;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    arm.add(blade);
    hub.add(arm);
  }
  g.add(hub);
  g.userData.blades = hub;
  return g;
}

// Winding blue river: glossy discs along a sine path on lighter banks,
// same construction as the Donutopia chocolate river, blue water.
function blueRiver(g, h, x0, x1, zFn, width) {
  const bankMat = std(0xd9c08a, { roughness: 0.85 });
  const waterMat = std(0x2fa8e0, { roughness: 0.12, metalness: 0.25, emissive: 0x1a6fa8, emissiveIntensity: 0.25 });
  const shineMat = glow(0xbfefff, 0.35);
  for (let x = x0; x <= x1; x += 3.5) {
    const z = zFn(x);
    const y = h(x, z);
    const bank = new THREE.Mesh(new THREE.CircleGeometry(width + 1.4, 20), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(x, y + 0.07, z);
    g.add(bank);
    const water = new THREE.Mesh(new THREE.CircleGeometry(width, 20), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, y + 0.12, z);
    g.add(water);
    const shine = new THREE.Mesh(new THREE.CircleGeometry(width * 0.4, 14), shineMat);
    shine.rotation.x = -Math.PI / 2;
    shine.position.set(x - 0.6, y + 0.16, z - 0.4);
    g.add(shine);
  }
  return shineMat;
}

// Rainbow bridge: half torus with rainbow stripe segments over the river.
function rainbowBridge(x, z, h, ry) {
  const g = new THREE.Group();
  const cols = [0xff4d6d, 0xff8c42, 0xffd166, 0x06d6a0, 0x4d96ff, 0xb388ff];
  for (let i = 0; i < 6; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(5.2 - i * 0.55, 0.28, 8, 24, Math.PI),
      std(cols[i], { roughness: 0.4, emissive: cols[i], emissiveIntensity: 0.15 })
    );
    arc.position.y = 0;
    g.add(arc);
  }
  // Plank deck under the arch.
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const px = Math.cos(a) * 5.2;
    const py = Math.sin(a) * 5.2;
    const plank = box(0.9, 0.14, 1.8, std(0xfff2d9, { roughness: 0.7 }));
    plank.position.set(px, py - 0.35, 0);
    plank.rotation.z = a - Math.PI / 2;
    g.add(plank);
  }
  g.position.set(x, h(x, z), z);
  g.rotation.y = ry;
  return g;
}

// Oversized flower: thick stem, big colored petals, glowing center.
function bigFlower(color, s, rng) {
  const g = new THREE.Group();
  const stem = cyl(0.09 * s, 0.13 * s, 1.6 * s, std(0x2fae5f, { roughness: 0.8 }), 8);
  stem.position.y = 0.8 * s;
  stem.rotation.z = (rng() - 0.5) * 0.25;
  g.add(stem);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s, 10, 8), std(color, { roughness: 0.5 }));
    petal.scale.set(1, 0.35, 0.6);
    petal.position.set(Math.cos(a) * 0.55 * s, 1.7 * s, Math.sin(a) * 0.55 * s);
    petal.rotation.y = -a;
    g.add(petal);
  }
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  center.position.y = 1.75 * s;
  g.add(center);
  return g;
}

// Dirt path: flat tan discs from the spawn toward the village center.
function dirtPath(g, h, points) {
  const mat = std(0xd9b380, { roughness: 0.95 });
  for (const [x, z] of points) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 16), mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, h(x, z) + 0.1, z);
    g.add(disc);
  }
}

function riverZVillage(x) { return -14 + 5 * Math.sin(x * 0.08 + 1.2); }

// --- Mushroom Village: giant mushroom house, windmill, round trees,
// river, rainbow bridge. Spawn (0, 8) faces the mushroom house at (0, -20).
function buildVillage(terrain) {
  const rng = mulberry32(9101);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  const shineMat = blueRiver(g, h, -52, 52, riverZVillage, 3.4);

  // Giant mushroom house, the landmark, dead ahead of the spawn.
  const bigHouse = mushroomHouse(rng, 1.35);
  bigHouse.position.set(0, h(0, -20), -20);
  g.add(bigHouse);
  const houseSign = makeSign('TOONWORLD', '#ffe9a8', '#1d3a24');
  houseSign.position.set(0, h(0, -20) + 4.6, -15.6);
  g.add(houseSign);

  // Windmill on the right, blades turning in the tick.
  const mill = windmill();
  mill.position.set(17, h(17, -22), -22);
  mill.rotation.y = -0.5;
  g.add(mill);

  // Rainbow bridge over the river, left of the house.
  g.add(rainbowBridge(-14, riverZVillage(-14), h, 0.15));

  // Dirt path from spawn to the big house door.
  dirtPath(g, h, [[0, 6], [0, 2], [0.5, -2], [0, -6], [0, -10], [0, -14]]);

  // Near-field foreground around the spawn (0, 8): oversized flowers
  // and a small mushroom house, so the bottom of the first frame is
  // not bare ground.
  for (const [x, z, col] of [[-3, 11, 0xff4d6d], [4, 12, 0x4d96ff], [-5, 5, 0xffd166], [5, 4, 0xff8c42]]) {
    const f = bigFlower(col, 1.0 + rng() * 0.4, rng);
    f.position.set(x, h(x, z), z);
    g.add(f);
  }
  const nearHouse = smallMushroomHouse(rng, 0xff4d6d);
  nearHouse.position.set(-8, h(-8, 12), 12);
  g.add(nearHouse);

  // Round tree grove around the village, kept out of the spawn sightline.
  const treeCols = [0x2fa8e0, 0x2fae5f, 0xff8fb3, 0x7ec850];
  const trees = scatterPositions(rng, 14, {
    minR: 12, maxR: 48,
    avoid: [{ x: 0, z: -20, r: 9 }, { x: 0, z: 8, r: 6 }, { x: 17, z: -22, r: 6 }, { x: -14, z: riverZVillage(-14), r: 7 }],
    minGap: 5,
  });
  for (let i = 0; i < trees.length; i++) {
    const s = trees[i];
    const t = roundTree(treeCols[i % treeCols.length], s.s);
    t.position.set(s.x, h(s.x, s.z), s.z);
    g.add(t);
  }

  // Small mushroom cottages scattered through the village.
  const cottageCols = [0xff7b24, 0xff4d6d, 0x4d96ff, 0xb388ff];
  const cottages = scatterPositions(rng, 8, {
    minR: 14, maxR: 46,
    avoid: [{ x: 0, z: -20, r: 10 }, { x: 0, z: 8, r: 6 }, { x: 17, z: -22, r: 7 }],
    minGap: 6,
  });
  for (let i = 0; i < cottages.length; i++) {
    const s = cottages[i];
    const c = smallMushroomHouse(rng, cottageCols[i % cottageCols.length]);
    c.position.set(s.x, h(s.x, s.z), s.z);
    c.rotation.y = s.rot;
    g.add(c);
  }

  // Oversized flowers across the meadow.
  const flowers = scatterPositions(rng, 22, {
    minR: 5, maxR: 50,
    avoid: [{ x: 0, z: -20, r: 9 }, { x: 0, z: 8, r: 5 }],
    minGap: 3.5,
  });
  const flowerCols = [0xff4d6d, 0xffd166, 0x4d96ff, 0xff8c42, 0xb388ff];
  for (let i = 0; i < flowers.length; i++) {
    const s = flowers[i];
    const f = bigFlower(flowerCols[i % flowerCols.length], s.s, rng);
    f.position.set(s.x, h(s.x, s.z), s.z);
    g.add(f);
  }

  // Warm sun light over the village.
  const sun = new THREE.PointLight(0xffd166, 0.8, 46);
  sun.position.set(0, 9, -18);
  g.add(sun);
  g.userData.tick = (t) => {
    shineMat.opacity = 0.28 + 0.1 * Math.sin(t * 1.2);
    if (mill.userData.blades) mill.userData.blades.rotation.z = t * 0.5;
  };
  return g;
}

function riverZRiverside(x) { return -10 + 7 * Math.sin(x * 0.06); }

// --- Rainbow Riverside: open river bend, second windmill, mushroom
// cottages, round trees. Spawn (10, 2) faces the river bend and the
// bridge at (-2, -11): the old spawn (6, -8) sat ON the river center
// line (river z at x 6 is -7.5), so the astronaut landed in the water.
function buildRiverside(terrain) {
  const rng = mulberry32(9102);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  const shineMat = blueRiver(g, h, -52, 52, riverZRiverside, 4.0);

  // Rainbow bridge over the widest bend, dead ahead of the spawn.
  g.add(rainbowBridge(-2, riverZRiverside(-2), h, -0.1));

  // Windmill on the far bank.
  const mill = windmill();
  mill.position.set(-18, h(-18, -26), -26);
  mill.rotation.y = 0.6;
  g.add(mill);

  // A mid-size mushroom house on the near bank.
  const house = mushroomHouse(rng, 0.9);
  house.position.set(14, h(14, -18), -18);
  house.rotation.y = -0.7;
  g.add(house);

  // Near-field foreground around the spawn (10, 2): flowers + a small
  // cottage, so the bottom of the first frame is not bare ground.
  for (const [x, z, col] of [[6, 7, 0xff4d6d], [14, 7, 0x4d96ff], [6, -3, 0xffd166], [14, -3, 0xff8c42]]) {
    const f = bigFlower(col, 1.0 + rng() * 0.3, rng);
    f.position.set(x, h(x, z), z);
    g.add(f);
  }
  const nearHouse = smallMushroomHouse(rng, 0x4d96ff);
  nearHouse.position.set(4, h(4, 8), 8);
  g.add(nearHouse);

  // Round trees along both banks.
  const treeCols = [0x2fa8e0, 0x2fae5f, 0xff8fb3, 0x7ec850];
  const trees = scatterPositions(rng, 16, {
    minR: 10, maxR: 50,
    avoid: [{ x: 10, z: 2, r: 6 }, { x: -2, z: riverZRiverside(-2), r: 8 }, { x: -18, z: -26, r: 6 }, { x: 14, z: -18, r: 7 }],
    minGap: 5,
  });
  for (let i = 0; i < trees.length; i++) {
    const s = trees[i];
    const t = roundTree(treeCols[i % treeCols.length], s.s);
    t.position.set(s.x, h(s.x, s.z), s.z);
    g.add(t);
  }

  // Mushroom cottages and flowers across the meadow.
  const cottageCols = [0xff7b24, 0xff4d6d, 0x06d6a0, 0xffd166];
  const cottages = scatterPositions(rng, 7, {
    minR: 16, maxR: 48,
    avoid: [{ x: 10, z: 2, r: 6 }, { x: -18, z: -26, r: 7 }],
    minGap: 6,
  });
  for (let i = 0; i < cottages.length; i++) {
    const s = cottages[i];
    const c = smallMushroomHouse(rng, cottageCols[i % cottageCols.length]);
    c.position.set(s.x, h(s.x, s.z), s.z);
    c.rotation.y = s.rot;
    g.add(c);
  }
  const flowers = scatterPositions(rng, 24, {
    minR: 4, maxR: 50,
    avoid: [{ x: 10, z: 2, r: 5 }],
    minGap: 3.2,
  });
  const flowerCols = [0xff4d6d, 0xffd166, 0x4d96ff, 0xff8c42, 0xb388ff];
  for (let i = 0; i < flowers.length; i++) {
    const s = flowers[i];
    const f = bigFlower(flowerCols[i % flowerCols.length], s.s, rng);
    f.position.set(s.x, h(s.x, s.z), s.z);
    g.add(f);
  }

  const sun = new THREE.PointLight(0x9fe8ff, 0.7, 46);
  sun.position.set(-2, 9, -20);
  g.add(sun);
  g.userData.tick = (t) => {
    shineMat.opacity = 0.28 + 0.1 * Math.sin(t * 1.2 + 1);
    if (mill.userData.blades) mill.userData.blades.rotation.z = t * 0.45;
  };
  return g;
}

// Build one Toonworld zone. terrain is the object returned by
// createTerrain; the zone group sits on top of it.
export function buildToonZone(zoneId, terrain) {
  if (zoneId === 'riverside') return buildRiverside(terrain);
  return buildVillage(terrain);
}

export { EYE };
