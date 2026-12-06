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
import {
  PLANET_DATA, getPlanetData, getZone, isHollowUnlocked,
  getUnlockProgress, UNLOCK_RULE_TEXT,
} from './planetdata.js';

// Flight x/z mapped onto the chart area (percent of chart box).
// North (far planets, z -285) is the top of the chart; the ship starts
// at the bottom and the black hole sits below it. M12c: the x range
// covers -140..140 so the Toonworld and Letterverse nodes (x -125 and
// 125) sit inside the chart with their labels unclipped.
function toChart(x, z) {
  const cx = 8 + ((x + 140) / 280) * 84;
  const cy = 10 + ((z + 290) / 310) * 80;
  return { x: Math.max(8, Math.min(92, cx)), y: Math.max(8, Math.min(92, cy)) };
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

  // Build one DOM node button per planet, positioned over the chart.
  // Cartographic nudge: Astra Anime and Hollowveil chart within 45 px
  // of each other, so their 28 px dots and labels collide. A small
  // vertical nudge (Astra up, Hollowveil down) separates dot from
  // label without moving any other node; chart positions still encode
  // the real flight coordinates.
  const NODE_NUDGE = { astra: -14, hollow: 12 };
  const nodeEls = {};
  for (const p of PLANETS) {
    const data = getPlanetData(p.id);
    const btn = document.createElement('button');
    btn.className = 'map-node';
    btn.dataset.planet = p.id;
    const pos = toChart(p.pos[0], p.pos[2]);
    btn.style.left = pos.x + '%';
    btn.style.top = pos.y + '%';
    if (NODE_NUDGE[p.id]) btn.style.marginTop = NODE_NUDGE[p.id] + 'px';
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
    // Faint grid.
    ctx.strokeStyle = 'rgba(85,217,232,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo((w / 6) * i, 0); ctx.lineTo((w / 6) * i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (h / 5) * i); ctx.lineTo(w, (h / 5) * i); ctx.stroke();
    }
    const P = (id) => {
      const p = PLANETS.find((q) => q.id === id);
      const c = toChart(p.pos[0], p.pos[2]);
      return { x: (c.x / 100) * w, y: (c.y / 100) * h };
    };
    const origin = toChart(shipPos.x, shipPos.z);
    const ox = (origin.x / 100) * w, oy = (origin.y / 100) * h;
    // Circular star map (master board section 8): concentric orbit
    // rings around the ship, with a warm glow at the center, so the
    // chart reads as a round star map instead of a flat grid.
    const ringR = Math.min(w, h);
    const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, ringR * 0.22);
    glow.addColorStop(0, 'rgba(255,200,87,0.16)');
    glow.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ox, oy, ringR * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(85,217,232,0.13)';
    ctx.lineWidth = 1 * window.devicePixelRatio;
    for (const f of [0.14, 0.26, 0.38, 0.5]) {
      ctx.beginPath(); ctx.arc(ox, oy, ringR * f, 0, Math.PI * 2); ctx.stroke();
    }
    const unlocked = isHollowUnlocked();
    // Route lines: solid cyan to open planets, dashed purple to Hollowveil.
    ctx.lineWidth = 1.5 * window.devicePixelRatio;
    ctx.strokeStyle = 'rgba(85,217,232,0.45)';
    ctx.setLineDash([]);
    for (const id of ['nexus', 'donut']) {
      const t = P(id);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(t.x, t.y); ctx.stroke();
    }
    ctx.strokeStyle = unlocked ? 'rgba(138,111,214,0.7)' : 'rgba(138,111,214,0.35)';
    ctx.setLineDash([6 * window.devicePixelRatio, 5 * window.devicePixelRatio]);
    for (const id of ['nexus', 'donut']) {
      const t = P(id), hv = P('hollow');
      ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(hv.x, hv.y); ctx.stroke();
    }
    ctx.setLineDash([]);
    // M12b routes: solid cyan to the two new landable planets, dashed
    // pink to Astra Anime (locked teaser, route from Letterverse).
    ctx.strokeStyle = 'rgba(85,217,232,0.45)';
    for (const id of ['toon', 'letter']) {
      const t = P(id);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(t.x, t.y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,143,179,0.5)';
    ctx.setLineDash([6 * window.devicePixelRatio, 5 * window.devicePixelRatio]);
    const lt = P('letter'), at = P('astra');
    ctx.beginPath(); ctx.moveTo(lt.x, lt.y); ctx.lineTo(at.x, at.y); ctx.stroke();
    ctx.setLineDash([]);
    // Black hole marker at the bottom edge (the way back home).
    const bx = w * 0.5, by = h * 0.97;
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 2 * window.devicePixelRatio;
    ctx.beginPath(); ctx.arc(bx, by, 7 * window.devicePixelRatio, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,154,60,0.8)';
    ctx.font = (10 * window.devicePixelRatio) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('BLACK HOLE', bx, by - 12 * window.devicePixelRatio);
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
    const data = getPlanetData(id);
    previewGroup = buildPlanetShape({ id, color: data ? data.colorHex : 0xffffff });
    previewScene.add(previewGroup);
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
      const origin = toChart(shipPos.x, shipPos.z);
      dom.mapPlayer.style.left = origin.x + '%';
      dom.mapPlayer.style.top = origin.y + '%';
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
