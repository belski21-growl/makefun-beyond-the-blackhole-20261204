// xp.js - M14-A pilot XP and level system.
// Pure state module, no imports, so scan.js, missions.js, npc.js and
// workshop.js can all award or read XP without an import cycle.
// XP sources: scan +25, collect +15, mission complete +50 to +200,
// first talk with an NPC +10, trade +20, side mission complete +150.
// Level thresholds are cumulative: Lv 2 at 100 XP, Lv 3 at 300,
// Lv 4 at 600, Lv 5 at 1000. Total XP for level L is 50*L*(L-1).
// Level 2 unlocks Workshop level 2 upgrades (enforced in workshop.js).
// The old +500 XP that had nowhere to go is now the Veteran Bonus,
// granted once when M04 THE FIRST GATE completes (or, for saves that
// already finished M04 before this system existed, once on catch-up).
// Persisted in localStorage under bbh-xp. No em dashes anywhere.

const XP_KEY = 'bbh-xp';

export function xpForLevel(level) {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

function loadXp() {
  try {
    const v = JSON.parse(localStorage.getItem(XP_KEY) || 'null');
    if (v && typeof v.xp === 'number') {
      return { xp: Math.max(0, v.xp | 0), bonus500: !!v.bonus500 };
    }
  } catch (e) { /* corrupted save, start fresh */ }
  return { xp: 0, bonus500: false };
}

let state = loadXp();
let dom = null;
let lastRenderSig = '';

function save() {
  try { localStorage.setItem(XP_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

function toast(text, kind) {
  if (!dom || !dom.toasts) return;
  const el = document.createElement('div');
  el.className = 'scan-toast' + (kind ? ' ' + kind : '');
  el.textContent = text;
  dom.toasts.appendChild(el);
  setTimeout(() => el.classList.add('fade'), 3000);
  setTimeout(() => el.remove(), 3800);
}

export function initXp(d) {
  dom = d || null;
  renderXp();
}

// Render the XP line in the foot HUD (bar + level + text) and the
// flight HUD (one line in the destination box). Only touches the DOM
// when the text actually changed.
export function renderXp() {
  const level = levelFromXp(state.xp);
  const cur = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const pct = Math.round(((state.xp - cur) / (next - cur)) * 100);
  const sig = level + '|' + state.xp + '|' + pct;
  if (sig === lastRenderSig) return;
  lastRenderSig = sig;
  if (dom) {
    if (dom.footXpFill) dom.footXpFill.style.width = pct + '%';
    if (dom.footXpVal) dom.footXpVal.textContent = 'Lv ' + level;
    if (dom.footXpLine) {
      dom.footXpLine.textContent = state.xp + ' XP . ' + (next - state.xp) + ' XP to Lv ' + (level + 1);
    }
    if (dom.hudXp) dom.hudXp.textContent = 'PILOT Lv ' + level + ' . ' + state.xp + ' XP';
  }
}

export function getXp() { return state.xp; }
export function getPilotLevel() { return levelFromXp(state.xp); }
export function getXpProgress() {
  const level = levelFromXp(state.xp);
  return { xp: state.xp, level, cur: xpForLevel(level), next: xpForLevel(level + 1) };
}

// Award XP. opts.toast shows a toast (default false, the HUD number
// is the quiet feedback for scan and collect). opts.log writes an
// entry into the shared Discovery Log events list (bbh-events).
// Returns { xp, level, leveledUp }.
export function awardXp(amount, reason, opts) {
  const o = opts || {};
  const before = levelFromXp(state.xp);
  state.xp += amount;
  const level = levelFromXp(state.xp);
  const leveledUp = level > before;
  save();
  renderXp();
  if (o.toast && reason) toast('+' + amount + ' XP: ' + reason, leveledUp ? 'gold' : 'cyan');
  if (leveledUp) {
    toast('PILOT LEVEL UP: Lv ' + level, 'gold');
    if (level === 2) toast('Workshop Lv 2 upgrades unlocked.', 'gold');
  }
  return { xp: state.xp, level, leveledUp };
}

// The old +500 XP, now a real one-time Veteran Bonus on M04.
// Returns true only the first time it is granted.
// M15-C: maxAmount caps the payout (used by the catch-up path in
// missions.js, where the retroactive total is capped at 200 XP).
// A capped payout still claims the bonus: the unpaid remainder is
// forfeited, that is what the cap means. Live M04 completions call
// this with no cap and still pay the full 500.
export function grantLegacyBonus(silent, maxAmount) {
  if (state.bonus500) return false;
  state.bonus500 = true;
  save(); // persist the claim even when the capped payout is 0,
  // otherwise a reload would see bonus500 false again
  const pay = maxAmount === undefined ? 500 : Math.max(0, Math.min(500, maxAmount | 0));
  if (pay > 0) {
    const r = awardXp(pay, 'Veteran bonus: THE FIRST GATE', { toast: !silent });
    if (!silent) toast('VETERAN BONUS +' + pay + ' XP: the gate reward finally lands.', 'gold');
    return r.leveledUp !== undefined;
  }
  return true;
}

export function hasLegacyBonus() { return state.bonus500; }
