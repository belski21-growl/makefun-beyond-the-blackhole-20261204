// donut.js - Donutopia surface content (M5). Builds the two landing
// zones on top of the shared terrain from terrain.js.
// Design references (researched before building):
// - Candy Land board game (iheartcraftythings / coloringninja): Gumdrop
//   Hills, Chocolate Chip River, Peppermint Forest, Lollipop Woods,
//   caramel river winding between the game path, rainbow bridge.
// - Candyland dreamscape videos: river of liquid milk chocolate,
//   gingerbread architecture, peppermint-stick bridge, frosting hills,
//   cotton candy mountains, lollipop trees, sugar snowfall.
// The recipe taken from both: a winding glossy chocolate river with
// lighter banks, frosting hills in pink/cream/cocoa (never one flat
// pink sheet), rainbow sprinkle capsules as geology, candy cane poles,
// lollipop trees, and one big donut building as the harbor landmark.

import { mulberry32, scatterPositions } from './terrain.js';

const EYE = 1.7;

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0.1 }, opts || {}));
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
  g.fillStyle = bg || '#3a1526';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg || '#ffd9ec';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg || '#ffd9ec';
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

// Rainbow sprinkle colors, shared by both zones.
const SPRINKLE_COLS = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4d96ff, 0xb388ff, 0xff8c42, 0xffffff];

// One sprinkle capsule: short cylinder lying flat, bright color.
function sprinkleCapsule(color, s) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.7 * s, 8),
    std(color, { roughness: 0.35, metalness: 0.05 })
  );
  m.rotation.z = Math.PI / 2;
  return m;
}

// Scatter sprinkle capsules on the ground, deterministic.
function sprinkleField(g, rng, h, count, opts) {
  const spots = scatterPositions(rng, count, opts);
  for (const s of spots) {
    const cap = sprinkleCapsule(SPRINKLE_COLS[Math.floor(rng() * SPRINKLE_COLS.length)], s.s);
    cap.position.set(s.x, h(s.x, s.z) + 0.15, s.z);
    cap.rotation.y = s.rot;
    g.add(cap);
  }
}

// Candy cane pole: white pole with red spiral rings and a bent top.
function candyCane(height) {
  const g = new THREE.Group();
  const pole = cyl(0.22, 0.22, height, std(0xfff4f4, { roughness: 0.35 }), 12);
  pole.position.y = height / 2;
  g.add(pole);
  const ringMat = std(0xe63946, { roughness: 0.35 });
  for (let i = 1; i < height; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 16), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = i;
    g.add(ring);
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.22, 10, 20, Math.PI), std(0xfff4f4, { roughness: 0.35 }));
  hook.position.set(0.8, height, 0);
  hook.rotation.z = 0;
  g.add(hook);
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.07, 8, 20, Math.PI), ringMat);
  hookRing.position.set(0.8, height, 0);
  g.add(hookRing);
  return g;
}

// Lollipop tree: striped pole plus a big glossy candy sphere.
function lollipopTree(color, s) {
  const g = new THREE.Group();
  const pole = cyl(0.16 * s, 0.2 * s, 3.2 * s, std(0xfff4f4, { roughness: 0.4 }), 10);
  pole.position.y = 1.6 * s;
  g.add(pole);
  const candy = new THREE.Mesh(
    new THREE.SphereGeometry(1.3 * s, 20, 16),
    std(color, { roughness: 0.15, metalness: 0.05, emissive: color, emissiveIntensity: 0.15 })
  );
  candy.position.y = 3.9 * s;
  g.add(candy);
  // Swirl stripe around the candy ball.
  const swirl = new THREE.Mesh(new THREE.TorusGeometry(1.32 * s, 0.09 * s, 8, 32),
    std(0xffffff, { roughness: 0.3 }));
  swirl.position.y = 3.9 * s;
  swirl.rotation.x = Math.PI / 2.6;
  g.add(swirl);
  return g;
}

// Winding chocolate river: glossy dark discs along a sine path, each
// sitting on a wider lighter cocoa bank disc, following the terrain.
// M7: darker liquid (near-black cocoa), stronger bank contrast, and a
// moving shine so the river reads as liquid, not a flat strip. The
// shine material is returned so the zone tick can shimmer it.
function chocolateRiver(g, h, x0, x1, zFn, width) {
  const bankMat = std(0x9c6a30, { roughness: 0.85 });
  const chocMat = std(0x241005, { roughness: 0.08, metalness: 0.35 });
  const shineMat = glow(0xffd9a0, 0.3);
  for (let x = x0; x <= x1; x += 3.5) {
    const z = zFn(x);
    const y = h(x, z);
    const bank = new THREE.Mesh(new THREE.CircleGeometry(width + 1.6, 20), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(x, y + 0.07, z);
    g.add(bank);
    const choc = new THREE.Mesh(new THREE.CircleGeometry(width, 20), chocMat);
    choc.rotation.x = -Math.PI / 2;
    choc.position.set(x, y + 0.12, z);
    g.add(choc);
    const shine = new THREE.Mesh(new THREE.CircleGeometry(width * 0.45, 16), shineMat);
    shine.rotation.x = -Math.PI / 2;
    shine.position.set(x - 0.6, y + 0.16, z - 0.4);
    g.add(shine);
    // A second, smaller shine on the opposite side, so the gloss reads
    // from more than one angle.
    const shine2 = new THREE.Mesh(new THREE.CircleGeometry(width * 0.25, 12), shineMat);
    shine2.rotation.x = -Math.PI / 2;
    shine2.position.set(x + 1.2, y + 0.16, z + 0.7);
    g.add(shine2);
  }
  return shineMat;
}

// Sprinkle capsules in a small disc around a point (cx, cz), used for
// near-field foreground around a spawn. Seeded, so the same every run.
function nearSprinkles(g, rng, h, cx, cz, count) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = 3 + rng() * 6;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const cap = sprinkleCapsule(SPRINKLE_COLS[Math.floor(rng() * SPRINKLE_COLS.length)], 0.7 + rng() * 0.4);
    cap.position.set(x, h(x, z) + 0.15, z);
    cap.rotation.y = rng() * Math.PI * 2;
    g.add(cap);
  }
}

// Giant donut building: cream base, UPRIGHT pink frosting torus so
// the hole reads as a donut from the ground, sprinkles stuck on the
// front face, warm door glow. Spawn sees it from the +z side.
function donutBuilding(rng) {
  const g = new THREE.Group();
  const base = cyl(5.2, 5.8, 3.2, std(0xffe8c9, { roughness: 0.6 }), 28);
  base.position.y = 1.6;
  g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 2.0, 16, 40),
    std(0xff6fa5, { roughness: 0.3, emissive: 0xff6fa5, emissiveIntensity: 0.12 }));
  ring.rotation.x = 0.12;
  ring.position.y = 5.4;
  g.add(ring);
  // Frosting drips under the bottom arc, on the front face.
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * (1.15 + (i / 8) * 0.7) + rng() * 0.1;
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.5 + rng() * 0.3, 10, 8),
      std(0xff6fa5, { roughness: 0.3 }));
    drip.position.set(Math.cos(a) * 5.2, 5.4 + Math.sin(a) * 5.2, 1.7);
    drip.scale.y = 1.4;
    g.add(drip);
  }
  // Sprinkles stuck on the frosting ring, front face.
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const cap = sprinkleCapsule(SPRINKLE_COLS[i % SPRINKLE_COLS.length], 1.6);
    cap.position.set(Math.cos(a) * 4.6, 5.4 + Math.sin(a) * 4.6, 1.9);
    cap.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    g.add(cap);
  }
  const door = box(2.0, 2.6, 0.2, glow(0xffc857, 0.95));
  door.position.set(0, 1.3, 5.75);
  g.add(door);
  const sign = makeSign('DONUT', '#ffd9ec', '#3a1526');
  sign.position.set(0, 2.9, 5.9);
  g.add(sign);
  return g;
}

// Candy kiosk: round gumdrop shell, striped awning, glowing sign.
function candyKiosk(label, accent) {
  const g = new THREE.Group();
  const shell = cyl(2.0, 2.3, 2.4, std(0xfff4f4, { roughness: 0.5 }), 20);
  shell.position.y = 1.2;
  g.add(shell);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.0, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    std(accent, { roughness: 0.35, emissive: accent, emissiveIntensity: 0.25 }));
  dome.position.y = 2.4;
  g.add(dome);
  const counter = box(1.6, 0.8, 0.15, glow(0xffc857, 0.9));
  counter.position.set(0, 0.65, 2.25);
  g.add(counter);
  const sign = makeSign(label, '#ffffff', '#3a1526');
  sign.position.set(0, 2.0, 2.3);
  g.add(sign);
  return g;
}

// Wooden dock planks reaching over the river bank.
function dock(g, h, x, z, ry, len) {
  const planks = new THREE.Group();
  const wood = std(0x7a4a22, { roughness: 0.9 });
  for (let i = 0; i < len; i++) {
    const p = box(1.1, 0.18, 2.2, wood);
    p.position.set(0, 0.5, -i * 2.3);
    planks.add(p);
  }
  for (const s of [-0.5, 0.5]) {
    const post = cyl(0.12, 0.12, 1.6, std(0x5a3416, { roughness: 0.9 }), 8);
    post.position.set(s, 0.8, -len * 2.3 + 1);
    planks.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glow(0xffc857, 1));
    lamp.position.set(s, 1.7, -len * 2.3 + 1);
    planks.add(lamp);
  }
  planks.rotation.y = ry;
  planks.position.set(x, h(x, z), z);
  g.add(planks);
}

// Wafer boat: flat striped hull drifting on the chocolate river.
function waferBoat(x, z, h, ry) {
  const g = new THREE.Group();
  const hull = box(3.4, 0.5, 1.6, std(0xe8c98a, { roughness: 0.5 }));
  hull.position.y = 0.3;
  g.add(hull);
  for (let i = -1; i <= 1; i++) {
    const stripe = box(0.25, 0.55, 1.65, std(0xc98a3a, { roughness: 0.5 }));
    stripe.position.set(i * 1.1, 0.3, 0);
    g.add(stripe);
  }
  const mast = cyl(0.07, 0.07, 2.2, std(0x8a5a2e, { roughness: 0.8 }), 8);
  mast.position.y = 1.6;
  g.add(mast);
  const sail = box(1.4, 1.2, 0.06, std(0xff9ecb, { roughness: 0.6, side: THREE.DoubleSide }));
  sail.position.set(0.8, 1.8, 0);
  g.add(sail);
  g.position.set(x, h(x, z) + 0.15, z);
  g.rotation.y = ry;
  return g;
}

// Sprinkle hill: cone cluster in bright candy colors.
function sprinkleHill(x, z, h, rng, scale) {
  const g = new THREE.Group();
  const cols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4d96ff, 0xb388ff];
  for (let i = 0; i < 5; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry((1.6 - i * 0.2) * scale, (3.5 - i * 0.4) * scale, 10),
      std(cols[i % cols.length], { roughness: 0.4 }));
    cone.position.set((rng() - 0.5) * 4 * scale, (1.6 - i * 0.2) * scale, (rng() - 0.5) * 4 * scale);
    g.add(cone);
  }
  g.position.set(x, h(x, z), z);
  return g;
}

// Candy rock: glossy colored boulder.
function candyRock(color, s) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1.2 * s, 14, 12),
    std(color, { roughness: 0.25, metalness: 0.05 })
  );
  m.scale.y = 0.75;
  return m;
}

// Giant donut arch straddling the river: an upright frosted torus the
// player walks under, with sprinkles stuck on its front face. From the
// Donutopia reference: donut arches over a chocolate river.
function donutArch(rng) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 2.0, 16, 40),
    std(0xff6fa5, { roughness: 0.3, emissive: 0xff6fa5, emissiveIntensity: 0.12 }));
  g.add(ring);
  // Dough inner ring, so the hole reads as baked dough, not void.
  const dough = new THREE.Mesh(new THREE.TorusGeometry(7, 1.35, 12, 40),
    std(0xe8c98a, { roughness: 0.6 }));
  dough.position.z = -0.4;
  g.add(dough);
  // Sprinkles on the front face of the frosting.
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const cap = sprinkleCapsule(SPRINKLE_COLS[i % SPRINKLE_COLS.length], 1.8);
    cap.position.set(Math.cos(a) * 7, Math.sin(a) * 7, 1.9);
    cap.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    g.add(cap);
  }
  return g;
}

// NEBULA SPRITE (M12b creature, from the user reference): a purple
// blob with two antennae tipped with balls, two huge white eyes with
// dark pupils, and a wavy bottom edge. It bobs gently; the zone tick
// animates it via userData.sprite.
function nebulaSprite() {
  const g = new THREE.Group();
  const bodyMat = std(0xb388ff, { roughness: 0.35, emissive: 0xb388ff, emissiveIntensity: 0.2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 16), bodyMat);
  body.scale.y = 0.88;
  body.position.y = 1.1;
  g.add(body);
  // Wavy bottom edge: a row of small purple bumps under the body.
  for (let i = -2; i <= 2; i++) {
    const bump = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), bodyMat);
    bump.position.set(i * 0.42, 0.28, 0.15);
    g.add(bump);
  }
  // Two antennae, angled outward, each tipped with a ball.
  for (const s of [-1, 1]) {
    const ant = cyl(0.07, 0.09, 1.1, bodyMat, 8);
    ant.position.set(s * 0.42, 2.25, 0);
    ant.rotation.z = -s * 0.35;
    g.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bodyMat);
    tip.position.set(s * 0.62, 2.78, 0);
    g.add(tip);
  }
  // Two huge eyes: white balls, dark pupils, tiny highlight dots.
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    eye.position.set(s * 0.42, 1.35, 0.92);
    eye.scale.z = 0.55;
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.2 }));
    pupil.position.set(s * 0.42, 1.35, 1.22);
    pupil.scale.z = 0.5;
    g.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(0xffffff, 1));
    glint.position.set(s * 0.42 + 0.08, 1.45, 1.32);
    g.add(glint);
  }
  // Soft purple light under the sprite, so it reads at dusk.
  const light = new THREE.PointLight(0xb388ff, 0.7, 14);
  light.position.set(0, 1.2, 0);
  g.add(light);
  return g;
}

// Floating mini donut: a small frosted torus hovering in the sky.
function floatingDonut(color, rng) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.6, 12, 28),
    std(color, { roughness: 0.3, emissive: color, emissiveIntensity: 0.15 }));
  g.add(ring);
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const cap = sprinkleCapsule(SPRINKLE_COLS[i % SPRINKLE_COLS.length], 1.0);
    cap.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.55);
    cap.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    g.add(cap);
  }
  return g;
}

// River path shared by the harbor: z bends with x, close enough to
// the spawn (-6, 4) that the river reads in the first view.
function riverZ(x) { return -12 + 6 * Math.sin(x * 0.07); }

// --- Chocolate Harbor: riverfront docks, donut building, kiosks.
// Spawn (-6, 4) faces the river and the donut at (4, -18).
function buildHarbor(terrain) {
  const rng = mulberry32(5202);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  const shineMat = chocolateRiver(g, h, -52, 52, riverZ, 4.2);
  // Slow shimmer on the river gloss, so the chocolate looks liquid.
  g.userData.tick = (t) => { shineMat.opacity = 0.22 + 0.12 * Math.sin(t * 1.4); };

  // Near-field foreground around the spawn (-6, 4): sprinkles underfoot
  // plus a candy rock and a cane, so the bottom of the first frame is
  // not bare ground.
  nearSprinkles(g, rng, h, -6, 4, 26);
  const nearRock = candyRock(0xff4d6d, 1.1);
  nearRock.position.set(-1, h(-1, 9) + 0.5, 9);
  g.add(nearRock);
  const nearRock2 = candyRock(0x4d96ff, 0.9);
  nearRock2.position.set(-11, h(-11, 10) + 0.45, 10);
  g.add(nearRock2);
  const nearCane = candyCane(4);
  nearCane.position.set(-2, h(-2, 10), 10);
  g.add(nearCane);

  const donut = donutBuilding(rng);
  donut.position.set(6, h(6, -20), -20);
  g.add(donut);

  // M12b: giant donut arch over the river at x -30, the player walks
  // under it. River runs along x, so the arch plane faces x.
  const arch = donutArch(rng);
  arch.position.set(-30, h(-30, riverZ(-30)) + 5.5, riverZ(-30));
  arch.rotation.y = Math.PI / 2;
  g.add(arch);

  // Docks reaching from the near bank toward the river.
  dock(g, h, -4, -8, 0.1, 3);
  dock(g, h, -16, -8, -0.15, 3);
  dock(g, h, 14, -9, 0.25, 2);

  // Wafer boats on the river.
  g.add(waferBoat(-24, riverZ(-24), h, 0.4));
  g.add(waferBoat(10, riverZ(10), h, -0.3));
  g.add(waferBoat(30, riverZ(30), h, 0.2));

  // Candy kiosks along the near bank, kept OUT of the spawn sightline
  // (spawn (-6, 4) faces -z toward the river and the donut): the first
  // view must show river + donut, not two sign boards.
  const kiosks = [
    { label: 'CANDY', x: -19, z: -3, accent: 0xff4d6d },
    { label: 'COCOA', x: 17, z: -5, accent: 0x8a5a2e },
    { label: 'GUMDROP', x: -21, z: 7, accent: 0x06d6a0 },
  ];
  for (const k of kiosks) {
    const shop = candyKiosk(k.label, k.accent);
    shop.position.set(k.x, h(k.x, k.z), k.z);
    shop.rotation.y = Math.atan2(-k.x, -k.z);
    g.add(shop);
  }

  // Candy cane poles and lollipop trees near the bank.
  const canes = [[-9, -7, 4.5], [10, -6, 5], [-22, -2, 4], [18, -2, 5.5]];
  for (const [x, z, ht] of canes) {
    const c = candyCane(ht);
    c.position.set(x, h(x, z), z);
    c.rotation.y = rng() * 3;
    g.add(c);
  }
  const lollis = [[-14, 10, 0xff4d6d, 1], [12, 8, 0x4d96ff, 1.2], [-2, 12, 0xffd166, 0.9], [20, 4, 0x06d6a0, 1]];
  for (const [x, z, col, s] of lollis) {
    const t = lollipopTree(col, s);
    t.position.set(x, h(x, z), z);
    g.add(t);
  }

  // Sprinkle field on the near bank, kept off the river line.
  const riverAvoid = [];
  for (let x = -50; x <= 50; x += 10) riverAvoid.push({ x, z: riverZ(x), r: 6 });
  sprinkleField(g, rng, h, 90, {
    minR: 4, maxR: 48,
    avoid: [{ x: 6, z: -20, r: 9 }, { x: -6, z: 4, r: 5 }, ...riverAvoid],
    minGap: 2.2,
  });

  // Candy rocks scattered on the hills.
  const rocks = scatterPositions(rng, 12, {
    minR: 28, maxR: 50,
    avoid: [{ x: 6, z: -20, r: 9 }],
    minGap: 5,
  });
  const rockCols = [0xff4d6d, 0x4d96ff, 0xffd166, 0x06d6a0];
  for (let i = 0; i < rocks.length; i++) {
    const s = rocks[i];
    const rock = candyRock(rockCols[i % rockCols.length], s.s);
    rock.position.set(s.x, h(s.x, s.z) + 0.5, s.z);
    rock.rotation.y = s.rot;
    g.add(rock);
  }

  // Warm lights over the donut and the docks.
  const warm = new THREE.PointLight(0xffc857, 0.9, 42);
  warm.position.set(6, 8, -18);
  g.add(warm);
  const dockLight = new THREE.PointLight(0xffd9ec, 0.5, 30);
  dockLight.position.set(-8, 5, -8);
  g.add(dockLight);
  return g;
}

// --- Sprinkle Valley: open valley, sprinkle hills, candy rocks,
// lollipop grove. Spawn (6, -8) faces the grove at (0, -24).
function buildSprinkle(terrain) {
  const rng = mulberry32(7705);
  const g = new THREE.Group();
  const h = terrain.heightAt;

  // Three big sprinkle hills as valley landmarks.
  g.add(sprinkleHill(-16, -22, h, rng, 1.6));
  g.add(sprinkleHill(18, -26, h, rng, 1.3));
  g.add(sprinkleHill(-2, -34, h, rng, 1.9));

  // Lollipop grove in front of the spawn.
  const groveCols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4d96ff, 0xb388ff, 0xff8c42];
  const grove = scatterPositions(rng, 12, {
    minR: 14, maxR: 32,
    avoid: [{ x: 6, z: -8, r: 6 }, { x: -16, z: -22, r: 7 }, { x: 18, z: -26, r: 6 }],
    minGap: 4,
  });
  for (let i = 0; i < grove.length; i++) {
    const s = grove[i];
    const t = lollipopTree(groveCols[i % groveCols.length], s.s);
    t.position.set(s.x, h(s.x, s.z), s.z);
    g.add(t);
  }

  // Dense sprinkle field across the whole valley floor.
  sprinkleField(g, rng, h, 160, {
    minR: 3, maxR: 50,
    avoid: [{ x: 6, z: -8, r: 5 }, { x: -16, z: -22, r: 7 }, { x: 18, z: -26, r: 6 }, { x: -2, z: -34, r: 8 }],
    minGap: 1.8,
  });

  // Candy rocks, bigger and denser than in the harbor.
  const rocks = scatterPositions(rng, 18, {
    minR: 10, maxR: 50,
    avoid: [{ x: 6, z: -8, r: 5 }],
    minGap: 4.5,
  });
  const rockCols = [0xff4d6d, 0x4d96ff, 0xffd166, 0x06d6a0, 0xb388ff];
  for (let i = 0; i < rocks.length; i++) {
    const s = rocks[i];
    const rock = candyRock(rockCols[i % rockCols.length], s.s * 1.2);
    rock.position.set(s.x, h(s.x, s.z) + 0.6, s.z);
    rock.rotation.y = s.rot;
    g.add(rock);
  }

  // A few candy canes marking the valley entrance.
  for (const [x, z, ht] of [[-2, -2, 5], [12, -2, 4.5], [0, 6, 5.5]]) {
    const c = candyCane(ht);
    c.position.set(x, h(x, z), z);
    c.rotation.y = rng() * 3;
    g.add(c);
  }

  // One small kiosk, so the valley is not structure-free.
  const shop = candyKiosk('SPRINKLE', 0xb388ff);
  shop.position.set(-10, h(-10, 2), 2);
  shop.rotation.y = 0.8;
  g.add(shop);

  // M12b: NEBULA SPRITE creature in the grove, in view of the spawn
  // (6, -8). It bobs gently; the tick below animates it.
  const sprite = nebulaSprite();
  sprite.position.set(-4, h(-4, -16), -16);
  sprite.rotation.y = 0.5;
  g.add(sprite);

  // M12b: floating mini donuts in the sky over the valley.
  const floaters = [];
  for (const [x, z, col, y0] of [[-20, -30, 0xff6fa5, 11], [10, -34, 0x4d96ff, 13], [24, -10, 0xffd166, 10]]) {
    const fd = floatingDonut(col, rng);
    fd.position.set(x, h(x, z) + y0, z);
    g.add(fd);
    floaters.push({ mesh: fd, baseY: fd.position.y, phase: rng() * Math.PI * 2 });
  }
  g.userData.tick = (t) => {
    sprite.position.y = h(-4, -16) + 0.35 * Math.sin(t * 0.9);
    sprite.rotation.y = 0.5 + 0.3 * Math.sin(t * 0.4);
    for (const f of floaters) {
      f.mesh.position.y = f.baseY + 0.7 * Math.sin(t * 0.5 + f.phase);
      f.mesh.rotation.z = 0.15 * Math.sin(t * 0.3 + f.phase);
    }
  };

  // Near-field foreground around the spawn (6, -8): sprinkles underfoot
  // plus two candy rocks, so the bottom of the first frame is not bare.
  nearSprinkles(g, rng, h, 6, -8, 30);
  const nearRock = candyRock(0xffd166, 1.1);
  nearRock.position.set(1, h(1, -2) + 0.5, -2);
  g.add(nearRock);
  const nearRock2 = candyRock(0x06d6a0, 0.9);
  nearRock2.position.set(11, h(11, -3) + 0.45, -3);
  g.add(nearRock2);

  // Soft pink light over the grove.
  const pink = new THREE.PointLight(0xff9ecb, 0.7, 44);
  pink.position.set(0, 7, -22);
  g.add(pink);
  return g;
}

// Build one Donutopia zone. terrain is the object returned by
// createTerrain; the zone group sits on top of it.
export function buildDonutZone(zoneId, terrain) {
  if (zoneId === 'sprinkle') return buildSprinkle(terrain);
  return buildHarbor(terrain);
}

export { EYE };
