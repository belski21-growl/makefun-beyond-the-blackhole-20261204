// progress.js - M8 progression: planet resources + oxygen + energy.
// Resources are derived from the scanner inventory every tick (idempotent,
// so a reload can never double-count) and persisted under bbh-resources.
// Oxygen drains over about 4 minutes on foot; energy pays for scanner
// pulses and regens while idle. Both vitals show as bars in the foot HUD
// and both change how the game plays: empty oxygen forces a return to
// the ship, low energy blocks the scanner pulse.
// Design reference: Subnautica O2 bar (bottom-left numeric bar, PDA
// warning at low oxygen, forced return at zero) and NMS resource chips.
// No em dashes anywhere.
import { getOxygenMax, getEnergyMax, getPulseCost, getEnergyRegen, getUpgradeSummary } from './upgrades.js';

const RES_KEY = 'bbh-resources';
const OXYGEN_MAX = 100;
const OXYGEN_DRAIN = OXYGEN_MAX / 240; // percent per second, empty in ~4 min
const OXYGEN_LOW = 25;
const ENERGY_MAX = 100;
const ENERGY_PULSE_COST = 10;
const ENERGY_REGEN = 2; // percent per second while not pulsing

const ITEM_RESOURCE = {
  'Ring Shard': 'tech', 'Holo Circuit': 'tech', 'Holo Leaf': 'tech',
  'Frosting Shard': 'sugar', 'Cocoa Sample': 'sugar', 'Sprinkle Shard': 'sugar',
  'Signal Fragment': 'spore', 'Glow Spore': 'spore',
};

function loadRes() {
  try {
    const v = JSON.parse(localStorage.getItem(RES_KEY) || 'null');
    if (v && typeof v.tech === 'number') {
      return { tech: v.tech | 0, sugar: v.sugar | 0, spore: v.spore | 0 };
    }
  } catch (e) { /* corrupted save, start fresh */ }
  return { tech: 0, sugar: 0, spore: 0 };
}

export function createProgress(dom, opts) {
  const onOxygenEmpty = (opts && opts.onOxygenEmpty) || (() => {});
  let resources = loadRes();
  let oxygen = getOxygenMax();
  let energy = getEnergyMax();
  let warnedLow = false;
  let lastPulseAt = -10;
  let t = 0;
  let lastLowToastAt = -10;
  let lastResSig = '';
  let lastLogSig = '';

  function saveRes() {
    try { localStorage.setItem(RES_KEY, JSON.stringify(resources)); } catch (e) { /* ignore */ }
  }

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'scan-toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    dom.toasts.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  function refill(reason) {
    oxygen = getOxygenMax();
    warnedLow = false;
    dom.oxyFill.classList.remove('low', 'blink');
    if (reason === 'spaceport') {
      toast('Oxygen refilled at the Central Spaceport station.', 'cyan');
    }
    updateBars();
  }

  function updateBars() {
    // M12d: bars show percent of the upgraded maximum, so a bigger
    // tank still reads 100 percent when full.
    const oMax = getOxygenMax();
    const eMax = getEnergyMax();
    const o = Math.max(0, Math.round(oxygen / oMax * 100));
    const e = Math.max(0, Math.round(energy / eMax * 100));
    dom.oxyFill.style.width = o + '%';
    dom.oxyVal.textContent = o + '%';
    dom.oxyFill.classList.toggle('low', o <= OXYGEN_LOW);
    dom.energyFill.style.width = e + '%';
    dom.energyVal.textContent = e + '%';
    dom.energyFill.classList.toggle('low', energy < getPulseCost());
  }

  // M12d: owned upgrades line in the foot HUD vitals box.
  function refreshUpgradesLine() {
    if (!dom.upgradesEl) return;
    const summary = getUpgradeSummary();
    dom.upgradesEl.textContent = summary ? 'UPGRADES: ' + summary : '';
  }

  function update(dt, inventory) {
    t += dt;
    // Resources: recount from the inventory, so a reload or an old save
    // can never inflate the totals.
    const next = { tech: 0, sugar: 0, spore: 0 };
    for (const it of inventory || []) {
      const kind = ITEM_RESOURCE[it.item];
      if (kind) next[kind]++;
    }
    const sig = next.tech + '/' + next.sugar + '/' + next.spore;
    if (sig !== lastResSig) {
      lastResSig = sig;
      resources = next;
      saveRes();
      dom.resTech.textContent = String(next.tech);
      dom.resSugar.textContent = String(next.sugar);
      dom.resSpore.textContent = String(next.spore);
    }
    if (sig !== lastLogSig) {
      lastLogSig = sig;
      const upg = getUpgradeSummary();
      dom.logRes.innerHTML =
        '<span class="log-chip res-tech">TECH ' + next.tech + '</span>' +
        '<span class="log-chip res-sugar">SUGAR ' + next.sugar + '</span>' +
        '<span class="log-chip res-spore">SPORE ' + next.spore + '</span>' +
        '<span class="log-empty-line">Total collected: ' + (next.tech + next.sugar + next.spore) +
        ' resource units. Spend them at the Central Spaceport Workshop (B).</span>' +
        (upg ? '<span class="log-empty-line">Upgrades installed: ' + upg + '.</span>' : '');
      refreshUpgradesLine();
    }
    // Oxygen drains while on foot.
    oxygen -= OXYGEN_DRAIN * dt;
    if (oxygen <= OXYGEN_LOW && !warnedLow) {
      warnedLow = true;
      dom.oxyFill.classList.add('blink');
      toast('OXYGEN LOW - return to ship soon', 'gold');
    }
    if (oxygen <= 0) {
      oxygen = getOxygenMax();
      warnedLow = false;
      dom.oxyFill.classList.remove('low', 'blink');
      toast('OXYGEN DEPLETED - returning to ship.', 'gold');
      updateBars();
      onOxygenEmpty();
      return;
    }
    // Energy regens once a second has passed since the last pulse.
    if (t - lastPulseAt > 1 && energy < getEnergyMax()) {
      energy = Math.min(getEnergyMax(), energy + getEnergyRegen() * dt);
    }
    updateBars();
  }

  // Called by the scanner pulse hook in scan.js. Returns false when the
  // pulse is blocked, so scan.js cancels it before emitting anything.
  function tryPulse() {
    const cost = getPulseCost();
    if (energy >= cost) {
      energy -= cost;
      lastPulseAt = t;
      updateBars();
      return true;
    }
    if (t - lastLowToastAt > 2) {
      lastLowToastAt = t;
      toast('Scanner energy low - wait to recharge', 'gold');
    }
    return false;
  }

  updateBars();
  refreshUpgradesLine();

  return {
    update, refill, tryPulse,
    getVitals: () => ({
      oxygen: Math.max(0, Math.round(oxygen / getOxygenMax() * 100)),
      oxygenMax: getOxygenMax(),
      energy: Math.max(0, Math.round(energy / getEnergyMax() * 100)),
      energyMax: getEnergyMax(),
      pulseCost: getPulseCost(),
      resources: { tech: resources.tech, sugar: resources.sugar, spore: resources.spore },
      total: resources.tech + resources.sugar + resources.spore,
    }),
    getResources: () => ({ tech: resources.tech, sugar: resources.sugar, spore: resources.spore }),
    // Debug handles for automated verification only.
    setEnergy: (v) => { energy = Math.max(0, Math.min(getEnergyMax(), v)); updateBars(); },
    setOxygen: (v) => { oxygen = Math.max(0, Math.min(getOxygenMax(), v)); updateBars(); },
    refreshUpgradesLine,
  };
}
