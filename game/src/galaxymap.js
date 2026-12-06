// galaxymap.js - Full Galaxy Map (M3): visual star chart + planet briefing
// + landing zone selection. Replaces the M2 stub list of cards.
// Design references: No Man's Sky galactic map (nodes joined by route
// lines, current-location marker, minimap for orientation), Elite
// Dangerous system map (hover a body, right-side info panel with
// category / environment / hazards / resources), Outer Wilds (clean
// uncluttered HUD, tagged destinations). No OrbitControls anywhere;
// the chart is a 2D canvas with DOM node buttons on top.

import { PLANETS } from './flight.js';
import { buildPlanetShape } from './planetshapes.js';
import { NPC_BUILDERS } from './npc.js';
import {
  PLANET_DATA, getPlanetData, getZone, isHollowUnlocked,
  getUnlockProgress, UNLOCK_RULE_TEXT,
} from './planetdata.js';

// M15-E orbit layout (ref 215312): the black hole sits at the center
// of the chart and every planet rides its own concentric ring around
// it, instead of the old flight-coordinate scatter. Ring radius r is
// a fraction of half the chart's smaller side, angle a in degrees
// (0 = east, positive clockwise on screen because y points down).
// Angles and radii were picked so no two nodes come within 90 px of
// each other at the 1280x720 chart size (nearest pair Hollowveil to
// Toonworld, 95 px center to center) and the rings fill the chart
// (outer ring 0.88 of half the short side, so the Astra node stays
// inside the chart instead of clipping at the top edge). The YOU
// marker rides an inner ring of its own (r 0.16), its angle taken
// from the ship's flight bearing so it moves as the ship moves.
// Node buttons are positioned in pixels inside drawChart, where the
// chart size is known, so the DOM nodes sit exactly on the canvas
// rings at any panel size.
const ORBIT = {
  nexus:  { r: 0.32, a: 210 },
  donut:  { r: 0.44, a: 330 },
  hollow: { r: 0.55, a: 130 },
  toon:   { r: 0.67, a: 80 },
  letter: { r: 0.78, a: 20 },
  astra:  { r: 0.88, a: 245 },
};
function orbitPx(id, w, h) {
  const o = ORBIT[id];
  const R = Math.min(w, h) / 2;
  const rad = (o.a * Math.PI) / 180;
  return { x: w / 2 + Math.cos(rad) * o.r * R, y: h / 2 + Math.sin(rad) * o.r * R };
}
function shipOrbitPx(x, z, w, h) {
  const ang = (x === 0 && z === 0)
    ? 90 : (Math.atan2(z, x) * 180) / Math.PI;
  const R = Math.min(w, h) / 2;
  const rad = (ang * Math.PI) / 180;
  return { x: w / 2 + Math.cos(rad) * 0.16 * R, y: h / 2 + Math.sin(rad) * 0.16 * R };
}

export function createGalaxyMap(dom) {
  let open = false;
  let selected = null;      // planet id
  let selectedZone = null;  // zone id
  let onToggle = null;      // called with (open) so main.js can pause flight input
  let onLand = null;        // called with (planetId, zoneId) on CONFIRM LANDING
  let shipPos = { x: 0, z: 0 };

  const chart = dom.mapChart;
  const ctx = chart.getContext('2d');

  // M12-shapes: node icon per planet, an inline SVG miniature of the
  // real flight-view shape (donut, A, ghost, mushroom, pagoda, city),
  // instead of a plain colour disc. 32x32 viewBox, drawn in the
  // planet's own palette so the node reads even at 30 px.
  function mapNodeIcon(id) {
    if (id === 'donut') {
      return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="15" fill="#ff9ecb"/>' +
        '<circle cx="16" cy="16" r="14" fill="#ff6fa5"/>' +
        '<circle cx="16" cy="16" r="5.5" fill="#04060f"/>' +
        '<rect x="7" y="6" width="4" height="1.8" fill="#ff5a5a" transform="rotate(30 9 7)"/>' +
        '<rect x="21" y="5" width="4" height="1.8" fill="#55d9e8" transform="rotate(-25 23 6)"/>' +
        '<rect x="24" y="20" width="4" height="1.8" fill="#ffc857" transform="rotate(40 26 21)"/>' +
        '<rect x="6" y="21" width="4" height="1.8" fill="#7be495" transform="rotate(-35 8 22)"/>' +
        '<rect x="14" y="25" width="4" height="1.8" fill="#7655d9" transform="rotate(15 16 26)"/></svg>';
    }
    if (id === 'letter') {
      return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="15" fill="#d9a441"/>' +
        '<text x="16" y="23" font-family="Arial" font-size="20" font-weight="bold" text-anchor="middle" fill="#3a2a10">A</text></svg>';
    }
    if (id === 'hollow') {
      return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="15" fill="#8a6fd6"/>' +
        '<path d="M16 5 a8 8 0 0 1 8 8 v9 l-2.7 -2.4 -2.6 2.4 -2.7 -2.4 -2.7 2.4 -2.6 -2.4 -2.7 2.4 v-9 a8 8 0 0 1 8 -8z" fill="#dde8ff"/>' +
        '<circle cx="13" cy="14" r="1.8" fill="#05030a"/><circle cx="19" cy="14" r="1.8" fill="#05030a"/>' +
        '<ellipse cx="16" cy="19.5" rx="2" ry="1.4" fill="#05030a"/></svg>';
    }
    if (id === 'toon') {
      return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="15" fill="#ffb020"/>' +
        '<rect x="13.5" y="17" width="5" height="7" fill="#fff6e8"/>' +
        '<path d="M6 17 a10 7 0 0 1 20 0 z" fill="#ff4d6d"/>' +
        '<circle cx="11" cy="13" r="1.6" fill="#fff"/><circle cx="17" cy="11" r="1.6" fill="#fff"/><circle cx="21" cy="14.5" r="1.3" fill="#fff"/></svg>';
    }
    if (id === 'astra') {
      return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="15" fill="#ff8fb3"/>' +
        '<polygon points="16,5 23,13 9,13" fill="#8a1f2d"/>' +
        '<polygon points="16,12 24,20 8,20" fill="#8a1f2d"/>' +
        '<rect x="12" y="20" width="8" height="6" fill="#f5e6c8"/>' +
        '<circle cx="7" cy="25" r="1.5" fill="#fff0f5"/><circle cx="25" cy="25" r="1.5" fill="#fff0f5"/></svg>';
    }
    // nexus: city towers with lit windows on a green hub disc.
    return '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
      '<circle cx="16" cy="16" r="15" fill="#2fae5f"/>' +
      '<rect x="7" y="13" width="5" height="13" fill="#9fb4c8"/>' +
      '<rect x="14" y="8" width="5" height="18" fill="#c8d4e0"/>' +
      '<rect x="21" y="15" width="5" height="11" fill="#7d94a8"/>' +
      '<rect x="8.5" y="16" width="2" height="2" fill="#55d9e8"/><rect x="15.5" y="12" width="2" height="2" fill="#ffc857"/><rect x="22.5" y="18" width="2" height="2" fill="#55d9e8"/>' +
      '<circle cx="16.5" cy="6" r="1.4" fill="#ff5a5a"/></svg>';
  }

  // Build one DOM node button per planet. Positions are set in
  // pixels by drawChart (layoutNodes), where the chart size is known,
  // so each node sits exactly on its orbit ring.
  const nodeEls = {};
  for (const p of PLANETS) {
    const data = getPlanetData(p.id);
    const btn = document.createElement('button');
    btn.className = 'map-node';
    btn.dataset.planet = p.id;
    btn.innerHTML =
      '<span class="map-node-dot" style="--pc:' + data.color + '">' + mapNodeIcon(p.id) + '</span>' +
      '<span class="map-node-label">' + p.name + '</span>' +
      '<span class="map-node-tag"></span>';
    btn.addEventListener('click', () => select(p.id));
    dom.mapNodes.appendChild(btn);
    nodeEls[p.id] = btn;
  }

  // Seeded starfield for the chart background (stable between opens).
  let seed = 42;
  function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  const bgStars = [];
  for (let i = 0; i < 90; i++) bgStars.push({ x: rand(), y: rand(), r: 0.5 + rand() * 1.3, a: 0.25 + rand() * 0.6 });

  function drawChart() {
    const w = chart.width = chart.clientWidth * window.devicePixelRatio;
    const h = chart.height = chart.clientHeight * window.devicePixelRatio;
    ctx.clearRect(0, 0, w, h);
    // Deep space background.
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, w, h);
    for (const s of bgStars) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#cfe8ff';
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r * window.devicePixelRatio, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const cx = w / 2, cy = h / 2;
    const R = Math.min(w, h) / 2;
    const P = (id) => orbitPx(id, w, h);
    const you = shipOrbitPx(shipPos.x, shipPos.z, w, h);
    const ox = you.x, oy = you.y;
    // M15-E: concentric orbit rings around the black hole at the chart
    // center, one ring per planet, like the reference star chart.
    // The rings are drawn first so nodes and routes sit on top.
    ctx.strokeStyle = 'rgba(85,217,232,0.20)';
    ctx.lineWidth = 1 * window.devicePixelRatio;
    for (const id in ORBIT) {
      ctx.beginPath(); ctx.arc(cx, cy, ORBIT[id].r * R, 0, Math.PI * 2); ctx.stroke();
    }
    // Black hole at the center: warm glow, dark disc, bright orange
    // accretion ring and a thin photon ring, like the menu black hole.
    const dpr = window.devicePixelRatio;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46 * dpr);
    glow.addColorStop(0, 'rgba(255,170,60,0.55)');
    glow.addColorStop(0.45, 'rgba(255,140,40,0.18)');
    glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 46 * dpr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(cx, cy, 13 * dpr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 2.5 * dpr;
    ctx.beginPath(); ctx.arc(cx, cy, 16 * dpr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.9)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath(); ctx.arc(cx, cy, 13.5 * dpr, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,154,60,0.9)';
    ctx.font = '700 ' + (10 * dpr) + 'px "BBH Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLACK HOLE', cx, cy + 32 * dpr);
    // Place the DOM nodes and the YOU marker on the rings, in pixels.
    for (const p of PLANETS) {
      const pos = P(p.id);
      nodeEls[p.id].style.left = pos.x + 'px';
      nodeEls[p.id].style.top = pos.y + 'px';
    }
    dom.mapPlayer.style.left = ox + 'px';
    dom.mapPlayer.style.top = oy + 'px';
    const unlocked = isHollowUnlocked();
    // M16-3: a route leg that passes too close to the black hole is
    // drawn as a quadratic curve that bulges around the disc instead
    // of a straight line through it. A leg curves when its closest
    // approach to the chart center is under BH_CLEAR (disc radius 13
    // plus margin, device px); legs that already clear stay exactly
    // straight. The control point sits past the leg's closest point
    // M, on the radial line from the center through M, pushed out by
    // the smallest k that leaves the sampled curve clear of the disc
    // (26 px), clear of the BLACK HOLE label (1 px) and clear of the
    // other planet nodes (18 px). The search runs once per chart
    // draw, so the detour follows the YOU marker as the ship moves.
    // At the 3-move pose this curves donut->hollow (closest 15.3 px,
    // through the ring) and YOU->toon (closest 13.4 px, grazing the
    // disc); the other five legs clear by 26.8 px or more and stay
    // straight. If the chord ran through the center, the bulge falls
    // back to the segment perpendicular.
    const BH_CLEAR = 26 * dpr;
    const BH_LABEL = { x0: cx - 33 * dpr, x1: cx + 33 * dpr, y0: cy + 25 * dpr, y1: cy + 32 * dpr };
    function routeLeg(ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let tStar = len2 ? ((cx - ax) * dx + (cy - ay) * dy) / len2 : 0;
      tStar = Math.max(0, Math.min(1, tStar));
      const mx = ax + tStar * dx, my = ay + tStar * dy;
      let ux = mx - cx, uy = my - cy;
      const dMin = Math.hypot(ux, uy);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      if (dMin >= BH_CLEAR) { ctx.lineTo(bx, by); ctx.stroke(); return; }
      if (dMin < 0.5) { ux = -dy; uy = dx; }
      const ulen = Math.hypot(ux, uy);
      ux /= ulen; uy /= ulen;
      const others = [];
      for (const id in ORBIT) {
        const p = P(id);
        if ((p.x !== ax || p.y !== ay) && (p.x !== bx || p.y !== by)) others.push(p);
      }
      function curveClear(k) {
        const cpx = mx + ux * k, cpy = my + uy * k;
        let minC = 1e9, minL = 1e9, minN = 1e9;
        for (let i = 0; i <= 80; i++) {
          const t = i / 80;
          const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cpx + t * t * bx;
          const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cpy + t * t * by;
          minC = Math.min(minC, Math.hypot(px - cx, py - cy));
          const lx = Math.max(BH_LABEL.x0 - px, 0, px - BH_LABEL.x1);
          const ly = Math.max(BH_LABEL.y0 - py, 0, py - BH_LABEL.y1);
          minL = Math.min(minL, Math.hypot(lx, ly));
          for (const o of others) minN = Math.min(minN, Math.hypot(px - o.x, py - o.y));
        }
        return { minC, minL, minN };
      }
      let bestK = 90, bestScore = -1e9;
      for (let k = 2; k <= 90; k += 2) {
        const c = curveClear(k);
        if (c.minC >= BH_CLEAR && c.minL >= 1 * dpr && c.minN >= 18 * dpr) { bestK = k; break; }
        const score = Math.min(c.minC - BH_CLEAR, c.minL, (c.minN - 18 * dpr) / 2);
        if (score > bestScore) { bestScore = score; bestK = k; }
      }
      ctx.quadraticCurveTo(mx + ux * bestK, my + uy * bestK, bx, by);
      ctx.stroke();
    }
    // Route lines: solid cyan to open planets, dashed purple to Hollowveil.
    ctx.lineWidth = 1.5 * window.devicePixelRatio;
    ctx.strokeStyle = 'rgba(85,217,232,0.45)';
    ctx.setLineDash([]);
    for (const id of ['nexus', 'donut']) {
      const t = P(id);
      routeLeg(ox, oy, t.x, t.y);
    }
    // M17-3b: only the Nexus Prime leg to Hollowveil is drawn. The
    // Donutopia leg is NOT drawn: it crossed the YOU to Toonworld leg
    // east of the black hole disc (0.2 px gap, see M17-3) and seven
    // curve shapes failed to separate them. Hollowveil stays connected
    // through Nexus Prime, so the map stays fully connected.
    // Connectivity data is untouched: this only removes one draw call.
    ctx.strokeStyle = unlocked ? 'rgba(138,111,214,0.7)' : 'rgba(138,111,214,0.35)';
    ctx.setLineDash([6 * window.devicePixelRatio, 5 * window.devicePixelRatio]);
    {
      const t = P('nexus'), hv = P('hollow');
      routeLeg(t.x, t.y, hv.x, hv.y);
    }
    ctx.setLineDash([]);
    // M12b routes: solid cyan to the two new landable planets, dashed
    // pink to Astra Anime (locked teaser, route from Letterverse).
    ctx.strokeStyle = 'rgba(85,217,232,0.45)';
    for (const id of ['toon', 'letter']) {
      const t = P(id);
      routeLeg(ox, oy, t.x, t.y);
    }
    ctx.strokeStyle = 'rgba(255,143,179,0.5)';
    ctx.setLineDash([6 * window.devicePixelRatio, 5 * window.devicePixelRatio]);
    const lt = P('letter'), at = P('astra');
    routeLeg(lt.x, lt.y, at.x, at.y);
    ctx.setLineDash([]);
  }

  // M13-galaxymap: the planet preview is a real 3D render of the
  // M12-shapes buildPlanetShape group, not the old 2D canvas drawing.
  // One small persistent WebGL renderer (300x300, transparent
  // background) renders the selected planet once per selection; its
  // canvas is reparented into the detail panel each time, so no new
  // context per click and no network. The readable +Z face points at
  // the preview camera. The group is about 40 units across (sphere
  // radius 17, Nexus ring 19.5, Hollowveil spires to y 23.5), so the
  // camera sits at z 58 with fov 50, framing the whole shape with a
  // small margin.
  // preserveDrawingBuffer lets the probe read the preview pixels back
  // (toDataURL) to prove the shape really rendered, not just a blank canvas.
  const previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  previewRenderer.setSize(300, 300, false);
  previewRenderer.setClearColor(0x000000, 0);
  previewRenderer.domElement.style.width = '100%';
  previewRenderer.domElement.style.height = '100%';
  previewRenderer.domElement.style.display = 'block';
  const previewScene = new THREE.Scene();
  previewScene.add(new THREE.AmbientLight(0xffffff, 0.95));
  const previewSun = new THREE.DirectionalLight(0xffffff, 1.2);
  previewSun.position.set(8, 12, 30);
  previewScene.add(previewSun);
  const previewCam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  previewCam.position.set(0, 3, 58);
  previewCam.lookAt(0, 1.5, 0);
  let previewGroup = null;
  let previewNpc = null;
  function renderPlanetPreview(id) {
    if (previewGroup) {
      previewScene.remove(previewGroup);
      previewGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      previewGroup = null;
    }
    if (previewNpc) {
      previewScene.remove(previewNpc);
      previewNpc.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      previewNpc = null;
    }
    const data = getPlanetData(id);
    previewGroup = buildPlanetShape({ id, color: data ? data.colorHex : 0xffffff });
    // M15-B: the gold A monument (0xd9a441) melts into the gold sphere
    // of the same color in this preview, same as the menu before M14-D.
    // Recolor only the A boxes (legs 15 tall, bar 7.2 wide, apex, all
    // BoxGeometry in gold, none of them the 2.2 glyph cubes) to dark
    // bronze, the same perceived color as the menu's 0x8a5a14. The
    // literal menu hex does NOT work here: the preview lights (ambient
    // 0.95 + directional 1.2, no tone mapping) blow 0x8a5a14 out to pale
    // yellow, and even 0x4a2f0e only renders as medium tan (148,122,101
    // on the leg faces, barely darker than the sphere at (250,200,85)).
    // So the preview uses a much darker base 0x2e1c08 that renders as
    // dark bronze under these lights. Preview instance only:
    // buildPlanetShape makes fresh materials per call, so flight keeps
    // the original gold A.
    if (id === 'letter') {
      previewGroup.traverse((o) => {
        if (!o.isMesh || !o.material || !o.material.color) return;
        if (o.material.color.getHex() !== 0xd9a441) return;
        const gp = o.geometry && o.geometry.parameters;
        if (!gp || gp.width === undefined) return;
        const isCube = gp.width === 2.2 && gp.height === 2.2 && gp.depth === 2.2;
        if (isCube) return;
        o.material.color.setHex(0x2e1c08);
        o.material.emissive.setHex(0x2e1c08);
        o.material.emissiveIntensity = 0.35;
      });
    }
    previewScene.add(previewGroup);
    // M14-A Astra teaser: MIRA, the chibi anime guide, stands in the
    // 3D preview beside the pagoda planet. She is a teaser only: the
    // planet stays LOCKED, no landing zone is offered for Astra.
    // M15-B: scale 3 to 6, moved from the right edge (8,-10,26) to
    // center-front (0,-11,26). At scale 3 she was ~42 px tall in the
    // 150 px circle, a small dot at the rim; at scale 6 she is ~84 px
    // tall, about 56 percent of the circle, with her pink twin-tails,
    // red dress and MIRA nameplate readable. Feet sit at y -11, inside
    // the circle with margin, clear of the pagoda (base y 7) and the
    // torii (x -11) behind her.
    if (id === 'astra') {
      previewNpc = NPC_BUILDERS.mira();
      previewNpc.scale.setScalar(6);
      previewNpc.position.set(0, -11, 26);
      previewScene.add(previewNpc);
    }
    previewRenderer.render(previewScene, previewCam);
  }

  function row(label, value) {
    return '<div class="map-row"><span class="map-row-lbl">' + label + '</span><span class="map-row-val">' + value + '</span></div>';
  }

  // Segmented gauge (8 segments) for the navigator-device panel:
  // words and bars, not a wall of numbers.
  function gauge(filled, cls) {
    let s = '<span class="gauge' + (cls ? ' ' + cls : '') + '">';
    for (let i = 0; i < 8; i++) s += '<i class="' + (i < filled ? 'on' : '') + '"></i>';
    return s + '</span>';
  }
  function hazardLevel(hazard) {
    if (hazard.indexOf('High') === 0) return 7;
    if (hazard.indexOf('Moderate') === 0) return 4;
    if (hazard.indexOf('Low') === 0) return 2;
    return 1;
  }
  function hazardClass(hazard) {
    if (hazard.indexOf('High') === 0) return 'danger';
    if (hazard.indexOf('Moderate') === 0) return 'warn';
    return '';
  }

  // Landing stepper (5 steps, ref Landing Zone Selection): step n is
  // current, earlier steps are done. Lives on the map panel element.
  function setMapStep(n) {
    const steps = dom.mapSteps;
    if (!steps) return;
    const items = steps.querySelectorAll('li');
    items.forEach((li, i) => {
      li.classList.toggle('done', i < n - 1);
      li.classList.toggle('active', i === n - 1);
    });
  }

  function select(id) {
    selected = PLANET_DATA[id] ? id : null;
    selectedZone = null;
    if (!selected) return;
    const data = PLANET_DATA[id];
    const locked = (id === 'hollow' && !isHollowUnlocked()) || id === 'astra';
    for (const k in nodeEls) nodeEls[k].classList.toggle('selected', k === id);
    dom.mapEmpty.classList.add('hidden');
    dom.mapZoneDetail.classList.add('hidden');
    const d = dom.mapDetail;
    d.classList.remove('hidden');
    const prog = getUnlockProgress();
    const lockNote = id === 'astra'
      ? '<p class="map-lock-note">LOCKED: Astra Anime is a future expansion. Pagoda spires and sakura groves wait beyond the next update. The route is charted, the landing window is not open yet.</p>'
      : locked
      ? '<p class="map-lock-note">LOCKED: ' + UNLOCK_RULE_TEXT +
        '<br>Progress: Nexus Prime ' + (prog.nexus ? 'landed' : 'not visited') +
        ' &nbsp;.&nbsp; Donutopia ' + (prog.donut ? 'landed' : 'not visited') + '</p>'
      : '';
    // M14-A: MIRA teaser card under the Astra lock note. Her 3D chibi
    // figure stands in the preview above; this card carries her voice.
    const teaser = id === 'astra'
      ? '<div class="map-teaser"><div class="map-teaser-head">MEET MIRA . SAKURA GUIDE</div>' +
        '<p class="map-teaser-quote">"Hi! I am MIRA, your guide to Astra Anime. The landing window opens in a future update, but I am already here waiting."</p>' +
        '<p>Finish the mission chain first. MIRA waits under the torii gate with a trade no workshop sells: one Sprite Stardust for a guide-kept secret. Landing stays locked until the update.</p></div>'
      : '';
    const charted = locked ? 0 : Math.round((data.discovery / 100) * 8);
    const hz = hazardLevel(data.hazard);
    d.innerHTML =
      '<div class="map-detail-top">' +
        '<div class="map-preview"></div>' +
        '<div class="map-detail-head">' +
          '<div id="mapDetailName">' + data.name + '</div>' +
          '<div class="map-detail-cat">' + data.category + '</div>' +
          '<span class="map-status ' + (locked ? 'locked' : 'ok') + '">' + (locked ? 'LOCKED' : 'AVAILABLE') + '</span>' +
        '</div>' +
      '</div>' +
      '<p class="map-detail-desc">' + data.desc + '</p>' +
      lockNote +
      teaser +
      '<div class="map-gauges">' +
        '<div class="map-gauge"><div class="g-lbl">CHARTED <span>' + (locked ? '??' : data.discovery + '%') + '</span></div>' + gauge(charted, '') + '</div>' +
        '<div class="map-gauge"><div class="g-lbl">HAZARD <span>' + data.hazard.split(':')[0] + '</span></div>' + gauge(hz, hazardClass(data.hazard)) + '</div>' +
      '</div>' +
      row('ENVIRONMENT', data.env) +
      row('RESOURCES', data.resources.join(', ')) +
      row('EQUIPMENT', data.equipment) +
      '<div class="map-zones-title">LANDING ZONES</div>' +
      '<div class="map-zones"></div>';
    d.querySelector('.map-preview').appendChild(previewRenderer.domElement);
    renderPlanetPreview(id);
    setMapStep(2);
    const zonesEl = d.querySelector('.map-zones');
    if (locked) {
      zonesEl.innerHTML = '<p class="map-lock-note">Landing zones unlock with the planet.</p>';
    } else {
      for (const z of data.zones) {
        const b = document.createElement('button');
        b.className = 'map-zone';
        b.innerHTML = '<span class="map-zone-name">' + z.name + '</span>' +
          '<span class="map-zone-diff">' + z.difficulty + '</span>';
        b.addEventListener('click', () => selectZone(z.id));
        zonesEl.appendChild(b);
      }
    }
  }

  function selectZone(zoneId) {
    const zone = getZone(selected, zoneId);
    if (!zone) return;
    selectedZone = zoneId;
    dom.mapDetail.querySelectorAll('.map-zone').forEach((b) => {
      b.classList.toggle('selected', b.textContent.indexOf(zone.name) === 0);
    });
    const zd = dom.mapZoneDetail;
    zd.classList.remove('hidden');
    setMapStep(3);
    zd.innerHTML =
      '<div class="map-zone-head">' + zone.name + '</div>' +
      row('LANDMARK', zone.landmark) +
      row('ENVIRONMENT', zone.env) +
      row('HAZARD', zone.hazard) +
      row('DIFFICULTY', zone.difficulty) +
      row('KNOWN DISCOVERIES', zone.discovery) +
      '<p class="map-detail-desc">' + zone.desc + '</p>' +
      '<button id="confirmLandBtn" class="land-btn">CONFIRM LANDING</button>';
    zd.querySelector('#confirmLandBtn').addEventListener('click', () => {
      if (onLand) onLand(selected, selectedZone);
    });
    zd.scrollIntoView({ block: 'nearest' });
  }

  function refreshNodes() {
    const unlocked = isHollowUnlocked();
    for (const id in nodeEls) {
      const el = nodeEls[id];
      const locked = (id === 'hollow' && !unlocked) || id === 'astra';
      el.classList.toggle('locked', locked);
      el.querySelector('.map-node-tag').textContent = locked ? (id === 'astra' ? 'SOON' : 'LOCKED') : (id === 'hollow' ? 'NEW' : '');
    }
  }

  function setOpen(v) {
    open = v;
    dom.mapOverlay.classList.toggle('hidden', !v);
    if (v) {
      const ship = dom.getShipPos ? dom.getShipPos() : null;
      if (ship) shipPos = { x: ship.x, z: ship.z };
      refreshNodes();
      drawChart();
      // Keep the previous selection when reopening; start clean otherwise.
      if (!selected) {
        dom.mapDetail.classList.add('hidden');
        dom.mapZoneDetail.classList.add('hidden');
        dom.mapEmpty.classList.remove('hidden');
        setMapStep(1);
      } else {
        setMapStep(selectedZone ? 3 : 2);
      }
    } else {
      selected = null;
      selectedZone = null;
      for (const k in nodeEls) nodeEls[k].classList.remove('selected');
    }
    if (onToggle) onToggle(v);
  }

  function toggle() { setOpen(!open); }
  function isOpen() { return open; }

  dom.mapClose.addEventListener('click', () => setOpen(false));
  window.addEventListener('resize', () => { if (open) drawChart(); });

  return {
    setOpen, toggle, isOpen, select, refresh: refreshNodes, setStep: setMapStep,
    set onToggle(fn) { onToggle = fn; },
    set onLand(fn) { onLand = fn; },
  };
}
