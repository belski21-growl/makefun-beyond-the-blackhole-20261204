// main.js - Entry point: shared Three.js setup, state machine, menu wiring.
// States: 'menu' (cinematic menu scene), 'cinematic' (opening sequence),
// 'flight' (space flight in the new universe), 'planet' (Nexus Prime
// placeholder, kept for M3/M4 landing wiring; not entered in the M2 flow).
// Renderer, resize handling and settings live here; scenes live in menu.js,
// cinematic.js, flight.js and planet.js. No em dashes anywhere.

import { createMenuScene } from './menu.js';
import { createPlanetView } from './planet.js';
import { createCinematic } from './cinematic.js';
import { createFlightView, PLANETS } from './flight.js';
import { createGalaxyMap } from './galaxymap.js';
import { createScanner } from './scan.js';
import { createMissions } from './missions.js';
import { createProgress } from './progress.js';
import { createWorkshop } from './workshop.js';
import { createNpcDialog } from './npc.js';
import { initXp, renderXp, getXp, getPilotLevel } from './xp.js';
import { createAudio } from './audio.js';
import { getLevels } from './upgrades.js';
import { getZone, markLanded, isHollowUnlocked } from './planetdata.js';

const menuEl = document.getElementById('menu');
const startBtn = document.getElementById('startBtn');
const settingsBtn = document.getElementById('settingsBtn');
const creditsBtn = document.getElementById('creditsBtn');
const settingsPanel = document.getElementById('settingsPanel');
const creditsPanel = document.getElementById('creditsPanel');
const settingsClose = document.getElementById('settingsClose');
const creditsClose = document.getElementById('creditsClose');
const qualityHigh = document.getElementById('qualityHigh');
const qualityLow = document.getElementById('qualityLow');
const sensitivityRange = document.getElementById('sensitivityRange');
const sensitivityVal = document.getElementById('sensitivityVal');

// Settings, persisted in localStorage. Defaults: high quality, 1.0x sensitivity.
const SETTINGS_KEY = 'bbh-settings';
let settings = { quality: 'high', sensitivity: 1 };
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  if (saved) {
    if (saved.quality === 'low' || saved.quality === 'high') settings.quality = saved.quality;
    if (typeof saved.sensitivity === 'number' && saved.sensitivity >= 0.5 && saved.sensitivity <= 2) {
      settings.sensitivity = saved.sensitivity;
    }
  }
} catch (e) { /* corrupted save, keep defaults */ }
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* storage unavailable */ }
}

// M12f: synthetic audio (Web Audio only, no files, no network).
// Created here so every module gets the same sound callback.
const audio = createAudio();
const sfx = (name) => audio.play(name);
let prevBoosting = false;
let prevUfoActive = false;

function syncMuteBtn() {
  const b = document.getElementById('muteBtn');
  if (b) b.textContent = audio.isMuted() ? 'SOUND: OFF (M)' : 'SOUND: ON (M)';
}

// States: 'menu', 'cinematic', 'flight', 'landing' (M3 approach
// sequence), 'planet' (on-foot exploration after landing).
let state = 'menu';
let scene, camera, renderer;
let menuView, planetView, flightView, cinematic, galaxyMap, scanner, missions, progress, workshop, npc;
const clock = new THREE.Clock();

// M3 landing state: ship lerps toward the target planet while the
// overlay narrates the descent, then control passes to planetView.
let landing = null;
let landedPlanet = null; // { planetId, zoneId } of the current surface stay
const landingOverlay = document.getElementById('landingOverlay');
const landingPhase = document.getElementById('landingPhase');
const landingSub = document.getElementById('landingSub');
const overlaySteps = document.getElementById('overlaySteps');

// Landing stepper on the overlay: step n is current, earlier done.
function setOverlayStep(n) {
  if (!overlaySteps) return;
  overlaySteps.querySelectorAll('li').forEach((li, i) => {
    li.classList.toggle('done', i < n - 1);
    li.classList.toggle('active', i === n - 1);
  });
}
const footHud = document.getElementById('footHud');
const footPlanet = document.getElementById('footPlanet');
const footZone = document.getElementById('footZone');
const footLandmark = document.getElementById('footLandmark');
const returnShipBtn = document.getElementById('returnShipBtn');

function startLanding(planetId, zoneId) {
  const planet = PLANETS.find((p) => p.id === planetId);
  const zone = getZone(planetId, zoneId);
  if (!planet || !zone) return;
  galaxyMap.setOpen(false);
  flightView.setEnabled(false);
  const ship = flightView.getShip();
  landing = {
    planetId, zoneId,
    t: 0, dur: 3.0,
    from: ship.position.clone(),
    to: new THREE.Vector3(planet.pos[0] * 0.9, planet.pos[1] * 0.9, planet.pos[2] * 0.9),
    planetPos: new THREE.Vector3(planet.pos[0], planet.pos[1], planet.pos[2]),
  };
  state = 'landing';
  landingOverlay.classList.remove('hidden', 'black');
  landingPhase.textContent = 'APPROACHING ' + planet.name.toUpperCase();
  landingSub.textContent = 'Destination: ' + zone.name;
  galaxyMap.setStep(4);
  setOverlayStep(4);
}

function updateLanding(dt) {
  landing.t += dt;
  const k = Math.min(1, landing.t / landing.dur);
  const e = k * k * (3 - 2 * k); // smoothstep
  const ship = flightView.getShip();
  ship.position.lerpVectors(landing.from, landing.to, e);
  // Chase the ship while it dives at the planet.
  const cam = flightView.camera;
  const dir = new THREE.Vector3().copy(landing.planetPos).sub(ship.position).normalize();
  cam.position.copy(ship.position).addScaledVector(dir, -11).add(new THREE.Vector3(0, 3.5, 0));
  cam.lookAt(landing.planetPos);
  if (landing.t < 1.0) {
    landingPhase.textContent = 'APPROACHING ' + PLANETS.find((p) => p.id === landing.planetId).name.toUpperCase();
  } else if (landing.t < 2.0) {
    landingPhase.textContent = 'ENTERING ATMOSPHERE';
    landingSub.textContent = 'Heat shield holding. Hold on.';
  } else {
    landingPhase.textContent = 'FINAL DESCENT';
    landingSub.textContent = 'Landing gear down. Touchdown imminent.';
  }
  if (k >= 1) {
    const done = landing;
    landing = null;
    landingOverlay.classList.add('black');
    landingPhase.textContent = 'TOUCHDOWN';
    galaxyMap.setStep(5);
    setOverlayStep(5);
    setTimeout(() => finishLanding(done), 450);
  }
}

function finishLanding(done) {
  sfx('landing');
  const landed = planetView.landOn(done.planetId, done.zoneId);
  landedPlanet = { planetId: done.planetId, zoneId: done.zoneId };
  markLanded(done.planetId);
  galaxyMap.refresh();
  landingOverlay.classList.add('hidden');
  landingOverlay.classList.remove('black');
  document.getElementById('hud').classList.add('hidden');
  footPlanet.textContent = landed.planet.name;
  footZone.textContent = landed.zone.name + '  .  ' + landed.zone.env;
  footLandmark.textContent = 'Landmark: ' + landed.zone.landmark + '  .  Hazard: ' + landed.zone.hazard;
  footHud.classList.remove('hidden');
  const unlocked = isHollowUnlocked();
  if (unlocked && done.planetId === 'donut') {
    footLandmark.textContent += '  .  NEW: Hollowveil coordinates revealed on the Galaxy Map.';
  }
  if (done.planetId === 'nexus' && done.zoneId === 'central') {
    // Central Spaceport runs an oxygen station: tanks refill on landing.
    footLandmark.textContent += '  .  OXYGEN STATION: tanks refilled here.';
    progress.refill('spaceport');
  }
  scanner.setZone(done.planetId, done.zoneId);
  scanner.setActive(true);
  missions.render();
  state = 'planet';
}

function returnToShip() {
  if (state !== 'planet' || !landedPlanet) return;
  const planet = PLANETS.find((p) => p.id === landedPlanet.planetId);
  const zone = getZone(landedPlanet.planetId, landedPlanet.zoneId);
  // Ship waits just outside the planet, facing back toward charted space.
  const sx = planet.pos[0] * 0.72, sz = planet.pos[2] * 0.72;
  const dx = -sx, dz = -sz;
  const len = Math.hypot(dx, dz) || 1;
  const heading = Math.atan2(-dx / len, -dz / len);
  flightView.resetPose({ x: sx, y: planet.pos[1] + 8, z: sz }, heading);
  footHud.classList.add('hidden');
  scanner.setActive(false);
  // Back aboard the ship: oxygen tanks refill.
  progress.refill();
  missions.render();
  const hud = document.getElementById('hud');
  hud.classList.remove('hidden');
  hud.querySelector('#hudDest .val').textContent = planet.name;
  hud.querySelector('#hudDest .sub').textContent =
    'OBJECTIVE: Returned from ' + zone.name + '. Open Galaxy Map (Tab).';
  state = 'flight';
  flightView.setEnabled(true);
}

// Flight HUD DOM handles, built once the DOM exists.
function buildHud() {
  const markersEl = document.getElementById('markers');
  const markers = PLANETS.map((p) => {
    const el = document.createElement('div');
    el.className = 'marker';
    el.innerHTML = '<span class="marker-name">' + p.name + '</span><span class="marker-dist"></span>';
    markersEl.appendChild(el);
    return { el, dist: el.querySelector('.marker-dist') };
  });
  return {
    root: document.getElementById('hud'),
    speed: document.getElementById('hudSpeed'),
    speedBar: document.getElementById('hudSpeedBar'),
    boostBar: document.getElementById('hudBoostBar'),
    boostState: document.getElementById('hudBoostState'),
    heading: document.getElementById('hudHeading'),
    warn: document.getElementById('hudWarn'),
    hint: document.getElementById('hudHint'),
    markers,
    // M12-hud: slim side panels (mission + ship on the left, target +
    // discovery log on the right). Refs only; each module fills its own.
    missionNum2: document.getElementById('hudMissionNum2'),
    missionTitle2: document.getElementById('hudMissionTitle2'),
    missionDesc2: document.getElementById('hudMissionDesc2'),
    missionBar: document.getElementById('hudMissionBar'),
    missionProg: document.getElementById('hudMissionProg'),
    shipBoost: document.getElementById('hudShipBoost'),
    shipScan: document.getElementById('hudShipScan'),
    shipLanded: document.getElementById('hudShipLanded'),
    shipUpg: document.getElementById('hudShipUpg'),
    targetName: document.getElementById('hudTargetName'),
    targetStatus: document.getElementById('hudTargetStatus'),
    targetDist: document.getElementById('hudTargetDist'),
    targetNext: document.getElementById('hudTargetNext'),
  };
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  // M14-D graphics: ACES filmic tone mapping so highlights roll off
  // instead of clipping to flat white (the menu disk core was 38
  // percent pure white) and blacks sit deeper; exposure 1.05 keeps
  // mid-tones readable after the filmic curve. Explicit sRGB output
  // (r152 default, pinned here so a vendor bump cannot wash it out).
  // M15-A shadows: the flight sun and the planet sun now cast real
  // shadows (see flight.js / planet.js), so the shadow map is on.
  // One 1024 map per active scene, one casting light each.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  menuView = createMenuScene();
  planetView = createPlanetView(renderer);
  planetView.setSensitivity(settings.sensitivity);
  // M14-A: XP system owns the HUD XP lines (foot + flight).
  initXp({
    toasts: document.getElementById('scanToasts'),
    footXpFill: document.getElementById('footXpFill'),
    footXpVal: document.getElementById('footXpVal'),
    footXpLine: document.getElementById('footXpLine'),
    hudXp: document.getElementById('hudXp'),
  });
  scanner = createScanner(planetView, {
    labels: document.getElementById('scanLabels'),
    flash: document.getElementById('scanFlash'),
    reticle: document.getElementById('scanReticle'),
    progress: document.getElementById('scanProgress'),
    progressFill: document.getElementById('scanProgressFill'),
    progressName: document.getElementById('scanProgressName'),
    toasts: document.getElementById('scanToasts'),
    objective: document.getElementById('footObjective'),
    discCount: document.getElementById('footDiscCount'),
    invCount: document.getElementById('footInvCount'),
    logBtn: document.getElementById('logBtn'),
    logPanel: document.getElementById('discoveryLog'),
    logList: document.getElementById('logList'),
    logInv: document.getElementById('logInv'),
    logCount: document.getElementById('logCount'),
    logClose: document.getElementById('logClose'),
    // M12-hud: slim flight Discovery Log panel (right edge).
    flightDiscCount: document.getElementById('hudDiscCount'),
    flightDiscLast: document.getElementById('hudDiscLast'),
    flightDiscInv: document.getElementById('hudDiscInv'),
    flightDiscTech: document.getElementById('hudDiscTech'),
    flightDiscSugar: document.getElementById('hudDiscSugar'),
    flightDiscSpore: document.getElementById('hudDiscSpore'),
    sound: sfx,
    // M8 hook: the progress module decides whether a scanner pulse may
    // fire (blocked when energy is below the pulse cost).
    onPulseAttempt: () => progress.tryPulse(),
  });
  // M8: mission chain + progression (resources, oxygen, energy).
  progress = createProgress({
    toasts: document.getElementById('scanToasts'),
    oxyFill: document.getElementById('footOxyFill'),
    oxyVal: document.getElementById('footOxyVal'),
    energyFill: document.getElementById('footEnergyFill'),
    energyVal: document.getElementById('footEnergyVal'),
    resTech: document.getElementById('footResTech'),
    resSugar: document.getElementById('footResSugar'),
    resSpore: document.getElementById('footResSpore'),
    logRes: document.getElementById('logRes'),
    upgradesEl: document.getElementById('footUpgrades'),
  }, {
    onOxygenEmpty: () => returnToShip(),
  });
  missions = createMissions(scanner, {
    toasts: document.getElementById('scanToasts'),
    missionNum: document.getElementById('footMissionNum'),
    missionTitle: document.getElementById('footMissionTitle'),
    missionDesc: document.getElementById('footMissionDesc'),
    objective: document.getElementById('footObjective'),
    objectiveLbl: document.getElementById('footObjectiveLbl'),
    flightMission: document.getElementById('hudMission'),
    // M12-hud: slim flight mission panel (left edge).
    flightMissionNum2: document.getElementById('hudMissionNum2'),
    flightMissionTitle2: document.getElementById('hudMissionTitle2'),
    flightMissionDesc2: document.getElementById('hudMissionDesc2'),
    flightMissionBar: document.getElementById('hudMissionBar'),
    flightMissionProg: document.getElementById('hudMissionProg'),
    logMissions: document.getElementById('logMissions'),
    sound: sfx,
  });
  // M12d: Central Spaceport Workshop (Nexus Prime Market + Research Lab).
  workshop = createWorkshop(scanner, progress, {
    panel: document.getElementById('workshopPanel'),
    list: document.getElementById('workshopList'),
    resLine: document.getElementById('workshopRes'),
    ownedLine: document.getElementById('workshopOwned'),
    close: document.getElementById('workshopClose'),
    toasts: document.getElementById('scanToasts'),
    sound: sfx,
  });
  document.getElementById('workshopBtn').addEventListener('click', () => workshop.toggle());
  document.getElementById('workshopBtnFlight').addEventListener('click', () => workshop.toggle());

  // M12e: interactive NPC dialog (ZORP on Nexus Prime, PIP on
  // Donutopia). Talk key is G; the planet view places the NPC mesh
  // and feeds the controller the player position each frame.
  // M14-A: the controller also gets the scanner (side missions and
  // trades spend and grant real inventory items) plus the toast and
  // log panels for its Discovery Log events.
  npc = createNpcDialog({
    panel: document.getElementById('npcPanel'),
    name: document.getElementById('npcName'),
    role: document.getElementById('npcRole'),
    topic: document.getElementById('npcTopic'),
    body: document.getElementById('npcBody'),
    actions: document.getElementById('npcActions'),
    next: document.getElementById('npcNext'),
    close: document.getElementById('npcClose'),
    prompt: document.getElementById('npcPrompt'),
    promptName: document.getElementById('npcPromptName'),
    hint: document.getElementById('footHint'),
    toasts: document.getElementById('scanToasts'),
    logEvents: document.getElementById('logEvents'),
    sound: sfx,
  }, { scanner });
  planetView.setNpc(npc);

  // Sync resources from the loaded inventory once at boot (dt 0: no
  // oxygen drain), so a reloaded save shows its stockpile immediately,
  // before the first landing. Found by the M8 verification run.
  progress.update(0, scanner.getInventory());
  planetView.setTick((t, dt) => {
    scanner.update(t, dt);
    missions.update();
    progress.update(dt, scanner.getInventory());
    renderXp();
  });
  const hud = buildHud();
  flightView = createFlightView(renderer, hud);
  flightView.setSensitivity(settings.sensitivity);

  cinematic = createCinematic(menuView, flightView, {
    flash: document.getElementById('flash'),
    cineText: document.getElementById('cineText'),
    cineMain: document.getElementById('cineMain'),
    cineSub: document.getElementById('cineSub'),
    skipHint: document.getElementById('skipHint'),
  });

  galaxyMap = createGalaxyMap({
    mapOverlay: document.getElementById('galaxyMap'),
    mapChart: document.getElementById('mapChart'),
    mapNodes: document.getElementById('mapNodes'),
    mapPlayer: document.getElementById('mapPlayer'),
    mapDetail: document.getElementById('mapDetail'),
    mapEmpty: document.getElementById('mapEmpty'),
    mapZoneDetail: document.getElementById('mapZoneDetail'),
    mapClose: document.getElementById('mapClose'),
    mapSteps: document.getElementById('mapSteps'),
    getShipPos: () => flightView.getShip().position,
  });
  galaxyMap.onToggle = (open) => {
    flightView.setMapOpen(open);
    if (!open) flightView.setEnabled(true);
  };
  galaxyMap.onLand = (planetId, zoneId) => startLanding(planetId, zoneId);
  returnShipBtn.addEventListener('click', returnToShip);

  applyQuality();

  window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    menuView.onResize(w, h);
    planetView.onResize(w, h);
    flightView.onResize(w, h);
    cinematic.onResize(w, h);
  });

  // Global keys: Esc skips the cinematic or closes the map; Tab toggles
  // the Galaxy Map during flight; T returns to the ship while on foot.
  // Flight keys are handled in flight.js.
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (state === 'cinematic') { cinematic.skip(); return; }
      if (state === 'flight' && galaxyMap.isOpen()) { galaxyMap.setOpen(false); return; }
    }
    if (e.code === 'Tab' && state === 'flight') {
      e.preventDefault();
      galaxyMap.toggle();
    }
    if (e.code === 'KeyT' && state === 'planet') returnToShip();
    if (e.code === 'KeyB' && (state === 'flight' || state === 'planet')) workshop.toggle();
    if (e.code === 'KeyG' && state === 'planet') npc.tryTalk();
    if (e.code === 'KeyM') { audio.unlock(); audio.toggleMute(); syncMuteBtn(); }
  });
  // Click skips the cinematic (after the 3s grace period inside skip()).
  renderer.domElement.addEventListener('click', () => {
    if (state === 'cinematic') cinematic.skip();
  });

  wireMenu();
  syncSettingsUI();
  syncMuteBtn();
  const unlockAudio = () => audio.unlock();
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  document.getElementById('muteBtn').addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    syncMuteBtn();
    sfx('uiClick');
  });

  // Tiny debug handle for automated verification (state + cinematic clock).
  window.__bbh = {
    getState: () => state,
    getRenderer: () => renderer,
    menuView,
    cinematic,
    flightView,
    galaxyMap,
    planetView,
    scanner,
    missions,
    progress,
    workshop,
    npc,
    getNpcStatus: () => npc.getStatus(),
    getUpgrades: () => getLevels(),
    buyUpgrade: (id) => workshop.buyUpgrade(id),
    getBoostMax: () => flightView.getBoostMax(),
    getScanRange: () => scanner.getScanRange(),
    getMissions: () => missions.getStatus(),
    getVitals: () => progress.getVitals(),
    getXp: () => ({ xp: getXp(), level: getPilotLevel() }),
    getLanded: () => landedPlanet,
    // M9 debug handle: force a UFO flyover immediately (natural spawns
    // still run on their own timer without this).
    spawnUfo: () => flightView.spawnUfo(),
    getUfoStatus: () => flightView.getUfoStatus(),
    audio,
    getAudioState: () => audio.getState(),
    toggleMute: () => { audio.unlock(); const m = audio.toggleMute(); syncMuteBtn(); return m; },
  };

  renderer.render(menuView.scene, menuView.camera);
  animate();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  if (flightView) {
    const inFlight = state === 'flight' || state === 'landing';
    const boosting = inFlight && flightView.isBoosting();
    if (boosting && !prevBoosting) sfx('boost');
    prevBoosting = boosting;
    audio.setEngine(inFlight ? flightView.getSpeed() / 125 : 0, boosting, inFlight);
    const ufoActive = flightView.getUfoStatus().active;
    if (ufoActive && !prevUfoActive) sfx('ufo');
    prevUfoActive = ufoActive;
  }
  if (state === 'menu') {
    menuView.update(t, dt);
    renderer.render(menuView.scene, menuView.camera);
  } else if (state === 'cinematic') {
    const frame = cinematic.update(t, dt);
    if (frame) {
      renderer.render(frame.scene, frame.camera);
    } else if (state === 'flight') {
      // Cinematic finished inside update(); render the flight view now.
      flightView.update(t, dt);
      renderer.render(flightView.scene, flightView.camera);
    }
  } else if (state === 'flight') {
    flightView.update(t, dt);
    renderer.render(flightView.scene, flightView.camera);
  } else if (state === 'landing') {
    if (landing) updateLanding(dt); // landing is null during the 450ms fade before finishLanding
    renderer.render(flightView.scene, flightView.camera);
  } else {
    planetView.update(t, dt);
    renderer.render(planetView.scene, planetView.camera);
  }
}

function applyQuality() {
  if (settings.quality === 'high') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  } else {
    renderer.setPixelRatio(1);
  }
  if (menuView) menuView.setQuality(settings.quality);
}

function syncSettingsUI() {
  qualityHigh.classList.toggle('active', settings.quality === 'high');
  qualityLow.classList.toggle('active', settings.quality === 'low');
  sensitivityRange.value = String(settings.sensitivity);
  sensitivityVal.textContent = settings.sensitivity.toFixed(1) + 'x';
}

function startGame() {
  audio.unlock();
  sfx('warp');
  startBtn.blur();
  menuEl.classList.add('hidden');
  menuEl.style.display = 'none';
  state = 'cinematic';
  cinematic.start(() => {
    state = 'flight';
    document.getElementById('hud').classList.remove('hidden');
    flightView.setEnabled(true);
  });
}

function wireMenu() {
  if (!startBtn) throw new Error('Start button not found');
  startBtn.addEventListener('click', () => {
    setTimeout(startGame, 100);
  });

  settingsBtn.addEventListener('click', () => {
    audio.unlock(); sfx('uiClick');
    settingsPanel.classList.remove('hidden');
    creditsPanel.classList.add('hidden');
  });
  creditsBtn.addEventListener('click', () => {
    audio.unlock(); sfx('uiClick');
    creditsPanel.classList.remove('hidden');
    settingsPanel.classList.add('hidden');
  });
  settingsClose.addEventListener('click', () => { sfx('uiClick'); settingsPanel.classList.add('hidden'); });
  creditsClose.addEventListener('click', () => { sfx('uiClick'); creditsPanel.classList.add('hidden'); });

  qualityHigh.addEventListener('click', () => {
    settings.quality = 'high';
    saveSettings();
    syncSettingsUI();
    applyQuality();
  });
  qualityLow.addEventListener('click', () => {
    settings.quality = 'low';
    saveSettings();
    syncSettingsUI();
    applyQuality();
  });
  sensitivityRange.addEventListener('input', () => {
    settings.sensitivity = parseFloat(sensitivityRange.value);
    saveSettings();
    syncSettingsUI();
    planetView.setSensitivity(settings.sensitivity);
    flightView.setSensitivity(settings.sensitivity);
  });
}

init();
