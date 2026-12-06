// scan.js - M6 scanner, collect, Discovery Log, on-foot HUD.
import { getScanRange } from './upgrades.js';
import { awardXp } from './xp.js';
// Design references (researched before building):
// - No Man's Sky Scanner + Analysis Visor: F releases a fast pulse
//   across the landscape, icons appear over targets in range with
//   distance, hold steady on a target and a progress meter fills,
//   unscanned targets read red, scanned ones read white, first
//   discovery pays out and lands in the Discoveries menu.
// - Metroid Prime Scan Visor: scannable objects are highlighted
//   (orange/red square brackets) while the visor is up, staying
//   locked on for a few seconds completes the scan and the entry
//   goes into the Log Book, already scanned targets dim.
// - NMS Discoveries menu: a list of everything found, grouped by
//   planet, with name, category and date, plus a completion count.
// The recipe taken from all three: pulse ring from the player,
// bracket-style labels with name and distance, hold-still progress,
// first-discovery notification, and a log panel that persists.
// No em dashes anywhere. Deterministic: no Math.random, only the
// clock and fixed seeds.

export const TOTAL_DISCOVERIES = 11;
// M12d: base range; the live range grows with the Scanner Range
// upgrade (30 + 10 per level). Read it fresh on every use.
const COLLECT_RANGE = 5;
const SCAN_TIME = 2.5;
const LABEL_TIME = 6;
const PULSE_TIME = 1.2;
const DISC_KEY = 'bbh-discoveries';
const INV_KEY = 'bbh-inventory';

// Scan targets, tied to props that already exist in each zone.
// anchor is the height above the ground for the label and the aim
// point. item is what E collects after the scan; null means the
// target is a landmark that cannot be collected (the gate).
export const SCAN_TARGETS = [
  {
    id: 'nexus-ring', planet: 'nexus', zone: 'central',
    name: 'Grand Departure Ring', cat: 'ARTIFACT', x: 0, z: -20, anchor: 9.5,
    item: 'Ring Shard', itemColor: 0x55d9e8,
    desc: 'A giant ring over the spaceport plaza. Its inner rim hums with the same symbol found on old wreck parts.',
  },
  {
    id: 'nexus-board', planet: 'nexus', zone: 'central',
    name: 'Holo Departure Board', cat: 'TECHNOLOGY', x: -9, z: -8, anchor: 3.4,
    item: 'Holo Circuit', itemColor: 0x55d9e8,
    desc: 'A floating departure board. Between the flight times, a strange glyph flickers for one frame.',
  },
  {
    id: 'nexus-tree', planet: 'nexus', zone: 'holo',
    name: 'Floating Holo Tree', cat: 'ARTIFACT', x: 0, z: -16, anchor: 7,
    item: 'Holo Leaf', itemColor: 0x7be495,
    desc: 'A tree made of light, floating above the garden. Its canopy pulses in a slow rhythm, like breathing.',
  },
  {
    id: 'donut-shop', planet: 'donut', zone: 'harbor',
    name: 'The Great Donut', cat: 'LANDMARK', x: 6, z: -20, anchor: 5.4,
    item: 'Frosting Shard', itemColor: 0xff6fa5,
    desc: 'A donut the size of a house, pink frosting and all. The sign says DONUT. It means it.',
  },
  {
    id: 'donut-river', planet: 'donut', zone: 'harbor',
    name: 'Chocolate River', cat: 'RESOURCE', x: 0, z: -12, anchor: 0.6,
    item: 'Cocoa Sample', itemColor: 0x8a5a2e,
    desc: 'A slow river of liquid chocolate. Warm, glossy, and technically a navigable waterway.',
  },
  {
    id: 'donut-hill', planet: 'donut', zone: 'sprinkle',
    name: 'Rainbow Sprinkle Hill', cat: 'RESOURCE', x: -16, z: -22, anchor: 3.5,
    item: 'Sprinkle Shard', itemColor: 0xffd166,
    desc: 'A hill of stacked candy cones in five bright colors. It crunches underfoot and smells sweet.',
  },
  {
    id: 'first-gate', planet: 'hollow', zone: 'spire',
    name: 'THE FIRST GATE', cat: 'ANCIENT STRUCTURE', x: 20, z: 14, anchor: 3.5,
    item: null, itemColor: 0x7be495, special: true,
    desc: 'An ancient gate of dark stone, its portal dim and not fully open. The same recurring symbol is carved on both pillars. It is waiting for something.',
  },
  {
    id: 'hollow-tower', planet: 'hollow', zone: 'spire',
    name: 'Broken Signal Tower', cat: 'ANCIENT STRUCTURE', x: 0, z: -28, anchor: 18,
    item: 'Signal Fragment', itemColor: 0xb388ff,
    desc: 'A snapped tower that still blinks a signal nobody can explain. The beacon on its stump never goes dark.',
  },
  {
    id: 'hollow-pillar', planet: 'hollow', zone: 'glowfen',
    name: 'Fen Light Pillar', cat: 'ANOMALY', x: 0, z: -26, anchor: 8,
    item: 'Glow Spore', itemColor: 0x9b7fd4,
    desc: 'A beam of violet light rising out of the fen. It has no source anyone can find, and it never moves.',
  },
  {
    id: 'nebula-sprite', planet: 'donut', zone: 'sprinkle',
    name: 'Nebula Sprite', cat: 'CREATURE', x: -4, z: -16, anchor: 1.8,
    item: 'Sprite Stardust', itemColor: 0xb388ff,
    desc: 'A purple blob with two antennae and huge eyes, floating just above the sprinkle fields. It hums when you get close.',
  },
  {
    id: 'hollow-dome', planet: 'hollow', zone: 'glowfen',
    name: 'Pink Lattice Dome', cat: 'ANCIENT STRUCTURE', x: -20, z: -30, anchor: 4,
    item: 'Lattice Shard', itemColor: 0xff8fb3,
    desc: 'A glowing pink lattice dome over old ruins. The lattice hums faintly, like a greenhouse that never stopped growing.',
  },
];

function loadJson(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}
function saveJson(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
}

// M12d: same item-to-resource map as progress.js. The workshop spends
// collected items, so a purchase removes them from the inventory and
// the resource totals drop on the next progress tick.
const ITEM_RESOURCE = {
  'Ring Shard': 'tech', 'Holo Circuit': 'tech', 'Holo Leaf': 'tech',
  'Frosting Shard': 'sugar', 'Cocoa Sample': 'sugar', 'Sprinkle Shard': 'sugar',
  'Signal Fragment': 'spore', 'Glow Spore': 'spore',
};

function fmtTime(ts) {
  const d = new Date(ts);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear() + ', ' +
    pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function createScanner(planetView, dom) {
  const scene = planetView.scene;
  const camera = planetView.camera;

  let active = false;
  let planetId = null;
  let zoneId = null;
  let zoneTargets = [];
  let discovered = {}; // id -> entry
  let inventory = []; // { item, targetId, time }
  let collected = {}; // targetId -> true
  let scanning = null; // { target, progress }
  let pulseT = -1; // seconds since pulse, -1 = no pulse
  let labelsUntil = 0; // clock seconds until labels hide
  let lastCamPos = new THREE.Vector3();
  let clockT = 0;

  for (const e of loadJson(DISC_KEY)) discovered[e.id] = e;
  for (const it of loadJson(INV_KEY)) {
    inventory.push(it);
    collected[it.targetId] = true;
  }

  // 3D group for pulse rings, target markers and collectible items.
  const scanGroup = new THREE.Group();
  scene.add(scanGroup);

  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.96, 1.0, 64),
    new THREE.MeshBasicMaterial({ color: 0x55d9e8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.visible = false;
  scanGroup.add(pulseRing);

  const burstRing = new THREE.Mesh(
    new THREE.RingGeometry(0.96, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  burstRing.rotation.x = -Math.PI / 2;
  burstRing.visible = false;
  scanGroup.add(burstRing);
  let burstT = -1;
  let burstPos = new THREE.Vector3();

  // Per-target runtime objects, rebuilt on every setZone.
  let markers = {}; // id -> ring mesh
  let items = {}; // id -> { group, baseY, phase }
  let labelEls = {}; // id -> div

  function groundY(x, z) {
    const g = planetView.getGroundHeight(x, z);
    return g === null ? 0 : g;
  }
  // M10 TPS: distances are measured from the ASTRONAUT, not the
  // camera. The camera sits 4.5m behind the player, so camera-based
  // distances would be wrong by metres and orbiting the camera would
  // look like the player moved and drain a scan in progress.
  function playerPos() {
    return planetView.getPlayerPos ? planetView.getPlayerPos() : camera.position;
  }
  function anchorPos(t) {
    return new THREE.Vector3(t.x, groundY(t.x, t.z) + t.anchor, t.z);
  }
  function distTo(t) {
    return playerPos().distanceTo(anchorPos(t));
  }
  function distXZ(t) {
    const p = playerPos();
    const dx = p.x - t.x;
    const dz = p.z - t.z;
    return Math.sqrt(dx * dx + dz * dz);
  }
  function angleTo(t) {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const to = anchorPos(t).sub(camera.position).normalize();
    return dir.angleTo(to);
  }

  function clearZoneObjects() {
    for (const id of Object.keys(markers)) scanGroup.remove(markers[id]);
    for (const id of Object.keys(items)) scanGroup.remove(items[id].group);
    for (const id of Object.keys(labelEls)) labelEls[id].remove();
    markers = {};
    items = {};
    labelEls = {};
    scanning = null;
  }

  function buildMarker(t) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.6, 40),
      new THREE.MeshBasicMaterial({
        color: discovered[t.id] ? 0x7be495 : 0xffc857,
        transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(t.x, groundY(t.x, t.z) + 0.25, t.z);
    ring.visible = false;
    scanGroup.add(ring);
    markers[t.id] = ring;
  }

  function buildLabel(t) {
    const el = document.createElement('div');
    el.className = 'scan-label';
    el.innerHTML = '<span class="scan-label-name"></span><span class="scan-label-dist"></span>';
    el.querySelector('.scan-label-name').textContent = discovered[t.id] ? t.name : '??? UNKNOWN SIGNAL';
    dom.labels.appendChild(el);
    labelEls[t.id] = el;
  }

  function spawnItem(t) {
    if (!t.item || collected[t.id]) return;
    const g = new THREE.Group();
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55),
      new THREE.MeshBasicMaterial({ color: t.itemColor })
    );
    gem.position.y = 0;
    g.add(gem);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.85, 32),
      new THREE.MeshBasicMaterial({ color: t.itemColor, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.8;
    g.add(halo);
    const gy = groundY(t.x, t.z);
    g.position.set(t.x, gy + 1.4, t.z);
    scanGroup.add(g);
    items[t.id] = { group: g, baseY: gy + 1.4, phase: t.x * 0.7 + t.z * 0.3 };
  }

  function setZone(pid, zid) {
    planetId = pid;
    zoneId = zid;
    clearZoneObjects();
    zoneTargets = SCAN_TARGETS.filter((t) => t.planet === pid && t.zone === zid);
    for (const t of zoneTargets) {
      buildMarker(t);
      buildLabel(t);
      if (discovered[t.id]) spawnItem(t);
    }
    updateHud();
  }

  function setActive(v) {
    active = v;
    if (!v) {
      scanning = null;
      scannerOff();
      pulseT = -1;
      pulseRing.visible = false;
      hideProgress();
      for (const id of Object.keys(labelEls)) labelEls[id].style.display = 'none';
      for (const id of Object.keys(markers)) markers[id].visible = false;
      dom.reticle.classList.add('hidden');
    } else {
      lastCamPos.copy(playerPos());
    }
  }

  function updateHud() {
    const d = Object.keys(discovered).length;
    dom.discCount.textContent = d + '/' + TOTAL_DISCOVERIES;
    dom.invCount.textContent = inventory.length + ' item' + (inventory.length === 1 ? '' : 's');
    // M14-C: the OBJECTIVE row is owned by missions.js now (it shows the
    // active mission's own objective). The old generic lines here
    // ("Scan 3 anomalies", "Collect 3 items", "Discover all 9 wonders")
    // never matched the active mission, so they are gone.
  }

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'scan-toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    dom.toasts.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  function showProgress(t) {
    dom.progress.classList.remove('hidden');
    dom.progressName.textContent = 'SCANNING: ' + t.name;
  }
  function hideProgress() {
    dom.progress.classList.add('hidden');
  }
  function setProgress(k) {
    dom.progressFill.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%';
  }

  function emitPulse() {
    pulseT = 0;
    labelsUntil = clockT + LABEL_TIME;
    pulseRing.visible = true;
    // M10 follow-up: the pulse leaves the scanner emitter in the
    // astronaut's hand, not empty air. Ring sits on the ground under
    // the emitter; the beam itself is lit by setScannerActive.
    const ep = planetView.getEmitterPos ? planetView.getEmitterPos() : playerPos();
    const gy = planetView.getGroundHeight(ep.x, ep.z);
    pulseRing.position.set(ep.x, (gy === null ? 0 : gy) + 0.3, ep.z);
    // Juice (game-feel): the astronaut raises the scanner arm on pulse.
    if (planetView.pulseArm) planetView.pulseArm();
    if (dom.sound) dom.sound('scan');
    if (planetView.setScannerActive) planetView.setScannerActive(true);
    dom.flash.classList.remove('go');
    void dom.flash.offsetWidth; // restart the CSS animation
    dom.flash.classList.add('go');
    dom.reticle.classList.remove('hidden');
  }
  function scannerOff() {
    if (planetView.setScannerActive) planetView.setScannerActive(false);
  }

  function bestTarget() {
    let best = null;
    let bestD = Infinity;
    for (const t of zoneTargets) {
      if (discovered[t.id]) continue;
      const d = distTo(t);
      if (d > getScanRange()) continue;
      if (angleTo(t) > 0.6) continue;
      if (d < bestD) { best = t; bestD = d; }
    }
    return best;
  }

  function completeDiscovery(t) {
    const entry = {
      id: t.id, name: t.name, planet: planetId, cat: t.cat,
      desc: t.desc, time: Date.now(), special: !!t.special,
    };
    discovered[t.id] = entry;
    saveJson(DISC_KEY, Object.values(discovered));
    scanning = null;
    scannerOff();
    hideProgress();
    toast('DISCOVERED: ' + t.name, t.special ? 'gold' : 'cyan');
    if (dom.sound) dom.sound('discovery');
    if (t.special) toast('The symbol repeats. Something old is waking.', 'gold');
    const ring = markers[t.id];
    if (ring) ring.material.color.setHex(0x7be495);
    const lbl = labelEls[t.id];
    if (lbl) lbl.querySelector('.scan-label-name').textContent = t.name;
    spawnItem(t);
    // M14-A: a first discovery pays XP. Quiet (no toast), the HUD
    // XP number is the feedback.
    awardXp(25, 'Discovered ' + t.name);
    updateHud();
    renderLog();
  }

  // M14-A: grant a reward item straight into the inventory (mission
  // and NPC rewards). tag keeps the entry distinct from a scanned
  // collect, so the same item name can appear twice.
  function grantItem(item, tag) {
    inventory.push({ item, targetId: tag || ('reward-' + Date.now()), time: Date.now() });
    saveJson(INV_KEY, inventory);
    updateHud();
    renderLog();
    return true;
  }

  function tryCollect() {
    if (!active) return;
    let near = null;
    let nearD = Infinity;
    for (const t of zoneTargets) {
      if (!discovered[t.id] || !t.item || collected[t.id]) continue;
      const d = distXZ(t);
      if (d < COLLECT_RANGE && d < nearD) { near = t; nearD = d; }
    }
    if (near) {
      collected[near.id] = true;
      inventory.push({ item: near.item, targetId: near.id, time: Date.now() });
      saveJson(INV_KEY, inventory);
      const it = items[near.id];
      if (it) {
        burstT = 0;
        burstPos.copy(it.group.position);
        burstPos.y = groundY(near.x, near.z) + 0.3;
        scanGroup.remove(it.group);
        delete items[near.id];
      }
      toast('+1 ' + near.item, 'cyan');
      if (dom.sound) dom.sound('collect');
      // M14-A: collecting pays XP. Quiet, the HUD XP number moves.
      awardXp(15, 'Collected ' + near.item);
      updateHud();
      renderLog();
      return;
    }
    // Near an unscanned target: remind the player to scan first.
    for (const t of zoneTargets) {
      if (!discovered[t.id] && distXZ(t) < COLLECT_RANGE) {
        toast('Scan it first with F.', '');
        return;
      }
    }
  }

  // M12d: remove collected items that pay a workshop cost. Returns
  // false without touching anything when the stock is short.
  function spendItems(cost) {
    const need = { tech: cost.tech || 0, sugar: cost.sugar || 0, spore: cost.spore || 0 };
    const have = { tech: 0, sugar: 0, spore: 0 };
    for (const it of inventory) {
      const kind = ITEM_RESOURCE[it.item];
      if (kind) have[kind]++;
    }
    if (have.tech < need.tech || have.sugar < need.sugar || have.spore < need.spore) return false;
    const left = { tech: need.tech, sugar: need.sugar, spore: need.spore };
    inventory = inventory.filter((it) => {
      const kind = ITEM_RESOURCE[it.item];
      if (kind && left[kind] > 0) { left[kind]--; return false; }
      return true;
    });
    saveJson(INV_KEY, inventory);
    updateHud();
    renderLog();
    return true;
  }

  function renderLog() {
    const list = Object.values(discovered).sort((a, b) => b.time - a.time);
    dom.logCount.textContent = list.length + ' / ' + TOTAL_DISCOVERIES + ' DISCOVERIES';
    // M12-hud: the same real numbers in the slim flight Discovery Log
    // panel (right edge): count, latest find, items, resource totals
    // counted from the inventory (same map as progress.js).
    if (dom.flightDiscCount) {
      dom.flightDiscCount.textContent = list.length + '/' + TOTAL_DISCOVERIES;
      dom.flightDiscLast.textContent = list.length
        ? 'Latest: ' + list[0].name + ' (' + (list[0].planet === 'nexus' ? 'Nexus Prime' : list[0].planet === 'donut' ? 'Donutopia' : 'Hollowveil') + ')'
        : 'No discoveries yet. Land and scan (F).';
      dom.flightDiscInv.textContent = inventory.length + ' item' + (inventory.length === 1 ? '' : 's');
      const res = { tech: 0, sugar: 0, spore: 0 };
      for (const it of inventory) {
        const kind = ITEM_RESOURCE[it.item];
        if (kind) res[kind]++;
      }
      dom.flightDiscTech.textContent = String(res.tech);
      dom.flightDiscSugar.textContent = String(res.sugar);
      dom.flightDiscSpore.textContent = String(res.spore);
    }
    if (!list.length) {
      dom.logList.innerHTML = '<div class="log-empty">No discoveries yet. Press F near a glowing signal to scan it.</div>';
    } else {
      dom.logList.innerHTML = list.map((e) => {
        const planetName = e.planet === 'nexus' ? 'Nexus Prime' : e.planet === 'donut' ? 'Donutopia' : 'Hollowveil';
        return '<div class="log-entry' + (e.special ? ' special' : '') + '">' +
          '<div class="log-name">' + e.name + '</div>' +
          '<div class="log-meta">' + planetName + ' . ' + e.cat + ' . ' + fmtTime(e.time) + '</div>' +
          '<div class="log-desc">' + e.desc + '</div></div>';
      }).join('');
    }
    dom.logInv.innerHTML = inventory.length
      ? inventory.map((it) => '<span class="log-chip">' + it.item + '</span>').join('')
      : '<span class="log-empty-line">Inventory empty. Scan a target, then press E near it.</span>';
  }

  function setLogOpen(v) {
    dom.logPanel.classList.toggle('hidden', !v);
    if (v) renderLog();
  }
  function isLogOpen() { return !dom.logPanel.classList.contains('hidden'); }

  document.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'KeyF') {
      if (isLogOpen()) return;
      // M8 hook: the progress module may block the pulse when scanner
      // energy is too low. Returning false cancels the pulse entirely.
      if (dom.onPulseAttempt && !dom.onPulseAttempt()) return;
      emitPulse();
      const t = bestTarget();
      if (t) {
        scanning = { target: t, progress: 0 };
        showProgress(t);
      }
    } else if (e.code === 'KeyE') {
      if (isLogOpen()) return;
      tryCollect();
    } else if (e.code === 'KeyL') {
      setLogOpen(!isLogOpen());
    } else if (e.code === 'Escape' && isLogOpen()) {
      setLogOpen(false);
    }
  });
  dom.logBtn.addEventListener('click', () => setLogOpen(!isLogOpen()));
  dom.logClose.addEventListener('click', () => setLogOpen(false));

  const projV = new THREE.Vector3();
  function update(t, dt) {
    clockT = t;
    if (!active) return;
    // Pulse ring: expand from the player to the scan range, then fade.
    if (pulseT >= 0) {
      pulseT += dt;
      const k = Math.min(1, pulseT / PULSE_TIME);
      const s = 1 + k * (getScanRange() - 1);
      pulseRing.scale.setScalar(s);
      pulseRing.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { pulseT = -1; pulseRing.visible = false; }
    }
    // Collect burst ring.
    if (burstT >= 0) {
      burstT += dt;
      const k = Math.min(1, burstT / 0.6);
      burstRing.position.copy(burstPos);
      burstRing.scale.setScalar(1 + k * 4);
      burstRing.material.opacity = 0.9 * (1 - k);
      burstRing.visible = true;
      if (k >= 1) { burstT = -1; burstRing.visible = false; }
    }
    // Floating collectible items bob and spin.
    for (const id of Object.keys(items)) {
      const it = items[id];
      it.group.position.y = it.baseY + 0.25 * Math.sin(t * 2 + it.phase);
      it.group.rotation.y = t * 0.8 + it.phase;
    }
    // Labels: visible for a while after a pulse, plus the scan target.
    const labelsOn = clockT < labelsUntil || scanning !== null;
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    for (const target of zoneTargets) {
      const el = labelEls[target.id];
      if (!el) continue;
      const d = distTo(target);
      const inRange = d <= getScanRange();
      const show = labelsOn && inRange;
      if (!show) { el.style.display = 'none'; continue; }
      projV.copy(anchorPos(target)).project(camera);
      if (projV.z > 1) { el.style.display = 'none'; continue; }
      const x = (projV.x * 0.5 + 0.5) * w;
      const y = (-projV.y * 0.5 + 0.5) * hgt;
      if (x < -40 || x > w + 40 || y < -20 || y > hgt + 20) { el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.classList.toggle('scanned', !!discovered[target.id]);
      el.classList.toggle('scanning', !!(scanning && scanning.target.id === target.id));
      el.querySelector('.scan-label-dist').textContent =
        (discovered[target.id] ? 'SCANNED . ' : '') + Math.round(d) + 'm';
      const ring = markers[target.id];
      if (ring) {
        ring.visible = true;
        ring.material.opacity = discovered[target.id] ? 0.35 : 0.55 + 0.3 * Math.sin(t * 4);
      }
    }
    for (const target of zoneTargets) {
      const ring = markers[target.id];
      if (ring && !labelEls[target.id]) ring.visible = false;
    }
    if (!labelsOn) {
      for (const id of Object.keys(markers)) markers[id].visible = false;
      dom.reticle.classList.add('hidden');
    }
    // Scan progress: the player must stay still and keep facing the
    // target. Moving or looking away drains the progress. Stillness
    // is measured on the ASTRONAUT (M10): orbiting the camera must
    // not drain a scan.
    if (scanning) {
      const target = scanning.target;
      const moved = playerPos().distanceTo(lastCamPos);
      const ok = distTo(target) <= getScanRange() && angleTo(target) <= 0.65 && moved < 0.03;
      if (ok) {
        scanning.progress += dt / SCAN_TIME;
        setProgress(scanning.progress);
        if (scanning.progress >= 1) completeDiscovery(target);
      } else {
        scanning.progress -= dt * 0.8;
        setProgress(scanning.progress);
        if (scanning.progress <= 0) {
          scanning = null;
          scannerOff();
          hideProgress();
        }
      }
    }
    lastCamPos.copy(playerPos());
  }

  renderLog();
  updateHud();

  return {
    setZone, setActive, update, renderLog,
    getDiscoveries: () => Object.values(discovered),
    getInventory: () => inventory.slice(),
    getTargets: () => zoneTargets.map((t) => ({
      id: t.id, name: t.name, x: t.x, z: t.z,
      dist: +distTo(t).toFixed(1), discovered: !!discovered[t.id],
      collected: !!collected[t.id],
    })),
    getScanning: () => (scanning ? { id: scanning.target.id, progress: +scanning.progress.toFixed(2) } : null),
    spendItems, grantItem,
    getScanRange: () => getScanRange(),
    getObjective: () => dom.objective.textContent,
    isLogOpen, setLogOpen,
  };
}
