// terrain.js - Reusable seeded terrain for on-foot planet exploration (M4).
// Deterministic value-noise heightfield plus scatter helpers. No unseeded
// Math.random anywhere: the same seed always builds the same world, so
// M5 (Donutopia, Hollowveil) can reuse these helpers with different seeds
// and palettes and get different but stable worlds.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer lattice hash, stable across runs and machines.
function hash2(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 974634)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  const ux = smooth(fx), uz = smooth(fz);
  const top = a + (b - a) * ux;
  const bot = c + (d - c) * ux;
  return top + (bot - top) * uz;
}

// Analytic height function. Flat inside flatRadius (plaza / landing
// area), rolling hills outside, blended smoothly in between. The mesh
// below is displaced with this exact function, so heightAt() matches
// what the player sees and walks on.
export function makeHeightFn(opts) {
  const seed = opts.seed || 1;
  const amp = opts.amplitude !== undefined ? opts.amplitude : 2.0;
  const freq = opts.frequency || 0.045;
  const flatR = opts.flatRadius || 24;
  const blend = opts.blend || 12;
  return function heightAt(x, z) {
    const r = Math.hypot(x, z);
    const mask = smooth(Math.min(1, Math.max(0, (r - flatR) / blend)));
    const n1 = valueNoise(x * freq, z * freq, seed);
    const n2 = valueNoise(x * freq * 2.7 + 13.7, z * freq * 2.7 + 7.1, seed + 101);
    const hills = (n1 * 0.65 + n2 * 0.35 - 0.5) * 2 * amp;
    return hills * mask;
  };
}

// Seeded scatter: deterministic positions inside a ring, skipping spots
// too close to any point in avoidList (each {x, z, r}).
export function scatterPositions(rng, count, opts) {
  const minR = opts.minR || 0;
  const maxR = opts.maxR || 50;
  const avoid = opts.avoid || [];
  const minGap = opts.minGap || 2.5;
  const out = [];
  let tries = 0;
  while (out.length < count && tries < count * 40) {
    tries += 1;
    const ang = rng() * Math.PI * 2;
    const rad = minR + Math.sqrt(rng()) * (maxR - minR);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    let ok = true;
    for (const a of avoid) {
      if (Math.hypot(x - a.x, z - a.z) < a.r) { ok = false; break; }
    }
    if (ok) {
      for (const p of out) {
        if (Math.hypot(x - p.x, z - p.z) < minGap) { ok = false; break; }
      }
    }
    if (ok) out.push({ x, z, rot: rng() * Math.PI * 2, s: 0.8 + rng() * 0.5 });
  }
  return out;
}

// Clamp a ground position inside the playable disc. Returns true when
// the position was clamped (hit the boundary).
export function clampToBounds(pos, radius) {
  const r = Math.hypot(pos.x, pos.z);
  if (r <= radius) return false;
  const k = radius / r;
  pos.x *= k;
  pos.z *= k;
  return true;
}

// Build the ground mesh. opts: seed, size (world units across), segments,
// amplitude, frequency, flatRadius, colors {low, high, flat}, plaza
// {radius, color} optional paved disc, boundsRadius, boundaryColor.
// Returns { group, heightAt, groundHeight, boundsRadius, plazaRadius,
// plazaTop }. groundHeight is the height of the VISIBLE surface: the
// paved plaza disc top (0.06) inside its radius, else the heightfield.
// heightAt alone is wrong for grounding anything that stands on the
// plaza: it returns 0 there while the disc the player actually sees
// and stands on sits 0.06 higher, so boots sank halfway into the disc.
export function createTerrain(opts) {
  const size = opts.size || 160;
  const segments = opts.segments || 96;
  const heightAt = makeHeightFn(opts);
  const boundsRadius = opts.boundsRadius || 55;
  const group = new THREE.Group();

  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(opts.colors.low);
  const cHigh = new THREE.Color(opts.colors.high);
  const cFlat = new THREE.Color(opts.colors.flat || opts.colors.low);
  const tmp = new THREE.Color();
  const flatR = opts.flatRadius || 24;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const r = Math.hypot(x, z);
    const flatMix = 1 - smooth(Math.min(1, Math.max(0, (r - flatR * 0.8) / 8)));
    const vary = valueNoise(x * 0.12 + 40, z * 0.12 + 9, (opts.seed || 1) + 7);
    tmp.copy(cLow).lerp(cHigh, Math.min(1, Math.max(0, h / 2 + vary * 0.5)));
    tmp.lerp(cFlat, flatMix * 0.85);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0.05,
  }));
  ground.receiveShadow = true; // M15-A: terrain catches real shadows
  group.add(ground);

  // Paved plaza disc over the flat center, slightly above the ground so
  // it never z-fights. Only when a plaza color is given.
  if (opts.plaza) {
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(opts.plaza.radius, 48),
      new THREE.MeshStandardMaterial({ color: opts.plaza.color, roughness: 0.6, metalness: 0.25 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.06;
    plaza.receiveShadow = true; // M15-A: plaza disc catches shadows
    group.add(plaza);
    // Thin glowing ring marking the plaza edge.
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(opts.plaza.radius - 0.25, opts.plaza.radius, 64),
      new THREE.MeshBasicMaterial({ color: opts.plaza.ringColor || 0x55d9e8, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.08;
    group.add(rim);
  }

  // Visible boundary: a ring of low glowing posts at boundsRadius, so
  // the player sees the edge instead of hitting an invisible wall.
  const postGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.2, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2a3648, roughness: 0.6, metalness: 0.5 });
  const tipGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const tipMat = new THREE.MeshBasicMaterial({ color: opts.boundaryColor || 0xffc857 });
  const postCount = 44;
  for (let i = 0; i < postCount; i++) {
    const a = (i / postCount) * Math.PI * 2;
    const x = Math.cos(a) * boundsRadius;
    const z = Math.sin(a) * boundsRadius;
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, heightAt(x, z) + 1.1, z);
    group.add(post);
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(x, heightAt(x, z) + 2.3, z);
    group.add(tip);
  }

  // M12a: visible-surface height. Inside the plaza disc the disc top
  // is the surface the astronaut stands on, not the heightfield.
  const plazaRadius = opts.plaza ? opts.plaza.radius : 0;
  const plazaTop = opts.plaza ? 0.06 : null;
  function groundHeight(x, z) {
    const h = heightAt(x, z);
    if (plazaTop !== null && Math.hypot(x, z) <= plazaRadius) return Math.max(h, plazaTop);
    return h;
  }

  return { group, heightAt, groundHeight, boundsRadius, plazaRadius, plazaTop };
}

export { mulberry32 };
