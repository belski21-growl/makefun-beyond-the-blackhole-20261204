// upgrades.js - M12d workshop: ship and suit upgrades bought with
// collected resources (TECH from Nexus Prime, SUGAR from Donutopia,
// SPORE from Hollowveil). Levels persist in localStorage under
// bbh-upgrades, same pattern as bbh-resources and bbh-missions.
// This module is pure data plus derived values: progress.js reads the
// vitals numbers, scan.js reads the scan range, flight.js reads the
// boost maximum. Buying spends real inventory items through the
// scanner, so the resource totals in progress.js drop on purchase.
// No em dashes anywhere. Deterministic: no Math.random.

const UP_KEY = 'bbh-upgrades';

// Base values, shared with the modules that consume them.
export const BASE_OXYGEN_MAX = 100;
export const BASE_ENERGY_MAX = 100;
export const BASE_PULSE_COST = 10;
export const BASE_SCAN_RANGE = 30;
export const BASE_BOOST_MAX = 100;

// One cost object per level (index 0 buys level 1). The whole resource
// pool is small (TECH 3, SUGAR 3, SPORE 2 from the 8 resource items),
// so level 1 of every upgrade costs the full pool between them and
// deeper levels force a real choice about what to specialise in.
export const UPGRADE_DEFS = [
  {
    id: 'oxygen-tank', name: 'Oxygen Tank', tag: 'SUIT',
    desc: 'A bigger suit tank from the Central Spaceport market. You stay out longer before the oxygen warning.',
    costs: [{ tech: 1, sugar: 1 }, { tech: 2, spore: 1 }, { tech: 2, sugar: 2, spore: 1 }],
    effectText: (lvl) => 'Max oxygen ' + (100 + 50 * lvl) + ' (about ' + (4 + 2 * lvl) + ' min on foot)',
  },
  {
    id: 'energy-cell', name: 'Energy Capacitor', tag: 'SUIT',
    desc: 'A Research Lab capacitor that holds more scanner charge and refills it faster.',
    costs: [{ sugar: 1, spore: 1 }, { sugar: 2, spore: 1 }, { tech: 2, sugar: 2 }],
    effectText: (lvl) => 'Max energy ' + (100 + 50 * lvl) + ', regen ' + (2 + lvl) + '/s',
  },
  {
    id: 'scan-efficiency', name: 'Scanner Efficiency', tag: 'SCANNER',
    desc: 'A tuned emitter from the Research Lab. Each pulse costs less energy, so you scan more often.',
    costs: [{ tech: 1 }, { tech: 2 }, { tech: 2, spore: 1 }],
    effectText: (lvl) => 'Energy per scan ' + Math.max(4, 10 - 2 * lvl) + ' (was 10)',
  },
  {
    id: 'scan-range', name: 'Scanner Range', tag: 'SCANNER',
    desc: 'A long-range dish that picks up signals from farther away. Distant labels and markers appear sooner.',
    costs: [{ spore: 1 }, { spore: 1, tech: 1 }, { spore: 2, sugar: 1 }],
    effectText: (lvl) => 'Scan range ' + (30 + 10 * lvl) + ' m (was 30 m)',
  },
  {
    id: 'boost-capacity', name: 'Boost Capacity', tag: 'SHIP',
    desc: 'A bigger boost cell for the ship. Hold SPACE longer before the boost meter runs dry.',
    costs: [{ sugar: 1 }, { sugar: 2 }, { sugar: 2, tech: 1 }],
    effectText: (lvl) => 'Boost meter max ' + (100 + 50 * lvl) + ' (was 100)',
  },
];

function loadLevels() {
  try {
    const v = JSON.parse(localStorage.getItem(UP_KEY) || 'null');
    if (v && typeof v === 'object') {
      const out = {};
      for (const d of UPGRADE_DEFS) {
        const n = v[d.id];
        if (typeof n === 'number' && n >= 0 && n <= d.costs.length) out[d.id] = n | 0;
      }
      return out;
    }
  } catch (e) { /* corrupted save, start fresh */ }
  return {};
}

let levels = loadLevels();

function save() {
  try { localStorage.setItem(UP_KEY, JSON.stringify(levels)); } catch (e) { /* ignore */ }
}

export function getLevel(id) {
  return levels[id] || 0;
}

export function getLevels() {
  const out = {};
  for (const d of UPGRADE_DEFS) out[d.id] = levels[d.id] || 0;
  return out;
}

export function getDef(id) {
  return UPGRADE_DEFS.find((d) => d.id === id) || null;
}

// Cost of the NEXT level, or null when the upgrade is maxed.
export function nextCost(id) {
  const d = getDef(id);
  if (!d) return null;
  const lvl = getLevel(id);
  return lvl >= d.costs.length ? null : d.costs[lvl];
}

export function canAfford(id, res) {
  const cost = nextCost(id);
  if (!cost) return false;
  return (res.tech || 0) >= (cost.tech || 0) &&
    (res.sugar || 0) >= (cost.sugar || 0) &&
    (res.spore || 0) >= (cost.spore || 0);
}

// Raises the level by one and saves. Returns false when maxed.
// The caller must already have spent the cost (scanner.spendItems).
export function buy(id) {
  const d = getDef(id);
  if (!d) return false;
  const lvl = getLevel(id);
  if (lvl >= d.costs.length) return false;
  levels[id] = lvl + 1;
  save();
  return true;
}

export function getUpgradeSummary() {
  const owned = UPGRADE_DEFS.filter((d) => getLevel(d.id) > 0)
    .map((d) => d.name + ' Lv' + getLevel(d.id));
  return owned.join(', ');
}

export function formatCost(cost) {
  if (!cost) return 'MAXED';
  const parts = [];
  if (cost.tech) parts.push('TECH ' + cost.tech);
  if (cost.sugar) parts.push('SUGAR ' + cost.sugar);
  if (cost.spore) parts.push('SPORE ' + cost.spore);
  return parts.join(' + ');
}

// Derived values read by the gameplay modules.
export function getOxygenMax() { return BASE_OXYGEN_MAX * (1 + 0.5 * getLevel('oxygen-tank')); }
export function getEnergyMax() { return BASE_ENERGY_MAX * (1 + 0.5 * getLevel('energy-cell')); }
export function getEnergyRegen() { return 2 + getLevel('energy-cell'); }
export function getPulseCost() { return Math.max(4, BASE_PULSE_COST - 2 * getLevel('scan-efficiency')); }
export function getScanRange() { return BASE_SCAN_RANGE + 10 * getLevel('scan-range'); }
export function getBoostMax() { return BASE_BOOST_MAX + 50 * getLevel('boost-capacity'); }
