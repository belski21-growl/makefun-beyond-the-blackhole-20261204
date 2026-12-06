// workshop.js - M12d workshop panel: Central Spaceport Workshop at
// Nexus Prime (Market + Research Lab, master board part 5). The panel
// lists every upgrade with its level, effect and resource cost. Buying
// spends real collected items through scanner.spendItems, so the
// resource totals drop and the effect applies at once. The panel opens
// from the HUD workshop buttons or with the B key, in flight or on
// foot. It never touches mission, scan, collect, planet or flight
// logic. No em dashes anywhere.

import {
  UPGRADE_DEFS, getLevel, nextCost, canAfford, buy, formatCost,
  getUpgradeSummary,
} from './upgrades.js';
import { getPilotLevel } from './xp.js';

export function createWorkshop(scanner, progress, dom) {
  let open = false;

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'scan-toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    dom.toasts.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  function costChips(cost) {
    if (!cost) return '<span class="ws-maxed">MAXED OUT</span>';
    const parts = [];
    if (cost.tech) parts.push('<span class="log-chip res-tech">TECH ' + cost.tech + '</span>');
    if (cost.sugar) parts.push('<span class="log-chip res-sugar">SUGAR ' + cost.sugar + '</span>');
    if (cost.spore) parts.push('<span class="log-chip res-spore">SPORE ' + cost.spore + '</span>');
    return parts.join('');
  }

  function render() {
    const res = progress.getResources();
    dom.resLine.innerHTML =
      '<span class="log-chip res-tech">TECH ' + res.tech + '</span>' +
      '<span class="log-chip res-sugar">SUGAR ' + res.sugar + '</span>' +
      '<span class="log-chip res-spore">SPORE ' + res.spore + '</span>' +
      '<span class="log-empty-line">Spend collected resources. Each purchase consumes the items.</span>';
    const summary = getUpgradeSummary();
    dom.ownedLine.textContent = summary
      ? 'INSTALLED: ' + summary
      : 'No upgrades installed yet.';
    let html = '';
    for (const d of UPGRADE_DEFS) {
      const lvl = getLevel(d.id);
      const maxed = lvl >= d.costs.length;
      const cost = nextCost(d.id);
      // M14-A: buying level 2 needs Pilot Level 2. Level 1 stays open
      // to every pilot, so the gate only bites on the second tier.
      const levelGated = !maxed && lvl === 1 && getPilotLevel() < 2;
      const afford = !maxed && !levelGated && canAfford(d.id, res);
      const pips = [0, 1, 2].map((i) => (i < lvl ? '●' : '○')).join(' ');
      html += '<div class="ws-row' + (maxed ? ' maxed' : '') + '">' +
        '<div class="ws-head"><span class="ws-name">' + d.name + '</span>' +
        '<span class="ws-tag">' + d.tag + '</span>' +
        '<span class="ws-pips">' + pips + '</span></div>' +
        '<div class="ws-desc">' + d.desc + '</div>' +
        '<div class="ws-effect">' + d.effectText(lvl) +
        (maxed ? ' (max level)' : ' . Next: ' + d.effectText(lvl + 1)) +
        (levelGated ? ' . Requires Pilot Level 2 (earn XP: scan, collect, missions).' : '') + '</div>' +
        '<div class="ws-buy"><span class="ws-cost">' + costChips(cost) + '</span>' +
        '<button class="ws-btn" data-upgrade="' + d.id + '"' +
        (maxed || !afford ? ' disabled' : '') + '>' +
        (maxed ? 'MAXED' : levelGated ? 'NEEDS LV 2' : afford ? 'BUY' : 'NEED MORE') + '</button></div>' +
        '</div>';
    }
    dom.list.innerHTML = html;
    dom.list.querySelectorAll('.ws-btn').forEach((btn) => {
      btn.addEventListener('click', () => buyUpgrade(btn.getAttribute('data-upgrade')));
    });
  }

  function buyUpgrade(id) {
    const def = UPGRADE_DEFS.find((d) => d.id === id);
    if (!def) return false;
    const cost = nextCost(id);
    if (!cost) return false;
    // M14-A: level 2 is gated behind Pilot Level 2, even by direct call.
    if (getLevel(id) === 1 && getPilotLevel() < 2) {
      if (dom.sound) dom.sound('deny');
      toast(def.name + ' Lv 2 needs Pilot Level 2. Earn XP first (scan, collect, missions).', 'gold');
      return false;
    }
    const res = progress.getResources();
    if (!canAfford(id, res)) {
      if (dom.sound) dom.sound('deny');
      toast('Not enough resources for ' + def.name + '.', 'gold');
      return false;
    }
    // Spend the real items first; if that fails, do not grant the level.
    if (!scanner.spendItems(cost)) {
      toast('Could not spend resources for ' + def.name + '.', 'gold');
      return false;
    }
    if (!buy(id)) {
      toast(def.name + ' is already maxed.', 'gold');
      return false;
    }
    // Refresh the resource HUD at once (the next tick would do it too).
    progress.update(0, scanner.getInventory());
    if (dom.sound) dom.sound('purchase');
    toast(def.name + ' Lv' + getLevel(id) + ' installed. ' + def.effectText(getLevel(id)), 'cyan');
    render();
    return true;
  }

  function setOpen(v) {
    open = !!v;
    dom.panel.classList.toggle('hidden', !open);
    // The flight and foot hint bars sit at the same screen spots as
    // the panel, so hide them while it is open (visibility only, so
    // the flight hint timer keeps its own hidden class state).
    for (const id of ['hudHint', 'footHint']) {
      const el = document.getElementById(id);
      if (el) el.style.visibility = open ? 'hidden' : '';
    }
    if (open) render();
  }
  function isOpen() { return open; }
  function toggle() { setOpen(!open); }

  dom.close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && open) setOpen(false);
  });

  render();
  return { setOpen, isOpen, toggle, render, buyUpgrade };
}
