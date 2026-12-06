// missions.js - M8 mission chain: four sequential missions, auto-advance,
// persisted in localStorage (bbh-missions). Checked every on-foot tick
// from main.js; it never touches scan.js logic. A mission already
// satisfied by an older save is marked done silently on load (catch-up),
// so no progress is lost and no stale toast fires.
// Design reference: No Man's Sky Log (primary mission list with
// objectives and counts, current mission hinted in the HUD) and Outer
// Wilds Ship Log (entries carry a status: new, more to explore, done).
// No em dashes anywhere.

import { isHollowUnlocked, hasLanded } from './planetdata.js';
import { awardXp, grantLegacyBonus } from './xp.js';

const MISSION_KEY = 'bbh-missions';
export const GATE_LINE = 'The gate stirs. Something old is waking.';

// M14-A mission XP. M04 also pays the old +500 XP Veteran Bonus
// (grantLegacyBonus, once per save).
const MISSION_XP = { M01: 50, M02: 75, M03: 100, M04: 150, M05: 150, M06: 200 };

// Item to resource map (same map as progress.js and scan.js).
const ITEM_RESOURCE = {
  'Ring Shard': 'tech', 'Holo Circuit': 'tech', 'Holo Leaf': 'tech',
  'Frosting Shard': 'sugar', 'Cocoa Sample': 'sugar', 'Sprinkle Shard': 'sugar',
  'Signal Fragment': 'spore', 'Glow Spore': 'spore',
};

function countResource(s, kind) {
  let n = 0;
  for (const it of s.scanner.getInventory()) {
    if (ITEM_RESOURCE[it.item] === kind) n += 1;
  }
  return n;
}
function hasItem(s, name) {
  return s.scanner.getInventory().some((it) => it.item === name);
}

function hasDiscovery(scanner, id) {
  return scanner.getDiscoveries().some((d) => d.id === id);
}

export const MISSION_DEFS = [
  {
    id: 'M01', title: 'FIRST LIGHT',
    desc: 'Scan the Grand Departure Ring at Nexus Prime Central Spaceport.',
    objective: 'Scan the Grand Departure Ring',
    check: (s) => hasDiscovery(s.scanner, 'nexus-ring'),
    progress: (s) => (hasDiscovery(s.scanner, 'nexus-ring') ? 1 : 0) + '/1',
  },
  {
    id: 'M02', title: 'FIELD HARVEST',
    desc: 'Collect 3 items from scanned targets, anywhere.',
    objective: 'Collect 3 items from scanned targets',
    check: (s) => s.scanner.getInventory().length >= 3,
    progress: (s) => Math.min(3, s.scanner.getInventory().length) + '/3',
  },
  {
    id: 'M03', title: 'CHART THE VOID',
    desc: 'Land on Nexus Prime and Donutopia to reveal Hollowveil.',
    objective: 'Land on Nexus Prime and Donutopia',
    check: () => isHollowUnlocked(),
    progress: () => ((hasLanded('nexus') ? 1 : 0) + (hasLanded('donut') ? 1 : 0)) + '/2',
  },
  {
    id: 'M04', title: 'THE FIRST GATE',
    desc: 'Scan THE FIRST GATE at Hollowveil Ruined Spire.',
    objective: 'Scan THE FIRST GATE at Hollowveil',
    check: (s) => hasDiscovery(s.scanner, 'first-gate'),
    progress: (s) => (hasDiscovery(s.scanner, 'first-gate') ? 1 : 0) + '/1',
  },
  {
    id: 'M05', title: "ZORP'S ERRAND",
    desc: 'ZORP needs 2 SPORE for the gate study. Collect 2 SPORE items at Hollowveil (Signal Fragment, Glow Spore).',
    objective: 'Collect 2 SPORE items at Hollowveil',
    check: (s) => countResource(s, 'spore') >= 2,
    progress: (s) => Math.min(2, countResource(s, 'spore')) + '/2',
  },
  {
    id: 'M06', title: 'STARDUST HARVEST',
    desc: 'Collect Sprite Stardust from the Nebula Sprite on Donutopia and hold 6 items in total.',
    objective: 'Collect Sprite Stardust, hold 6 items',
    check: (s) => hasItem(s, 'Sprite Stardust') && s.scanner.getInventory().length >= 6,
    progress: (s) => Math.min(6, s.scanner.getInventory().length) + '/6' +
      (hasItem(s, 'Sprite Stardust') ? ' + stardust' : ' (no stardust yet)'),
  },
];

function loadDone() {
  try {
    const v = JSON.parse(localStorage.getItem(MISSION_KEY) || 'null');
    if (v && Array.isArray(v.done)) return v.done.filter((id) => MISSION_DEFS.some((m) => m.id === id));
  } catch (e) { /* corrupted save, start fresh */ }
  return [];
}

export function createMissions(scanner, dom) {
  let done = loadDone();
  let complete = done.length >= MISSION_DEFS.length;
  let lastToast = null;

  function save() {
    try { localStorage.setItem(MISSION_KEY, JSON.stringify({ done, complete })); } catch (e) { /* ignore */ }
  }

  function toast(text, kind) {
    lastToast = text;
    const el = document.createElement('div');
    el.className = 'scan-toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    dom.toasts.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 3000);
    setTimeout(() => el.remove(), 3800);
  }

  function currentDef() {
    return MISSION_DEFS.find((m) => !done.includes(m.id)) || null;
  }

  // M14-A: completing a mission pays XP (and M04 pays the old +500
  // XP Veteran Bonus, once). M05 and M06 also pay a real item.
  function payReward(m, silent) {
    const xp = MISSION_XP[m.id] || 50;
    awardXp(xp, 'Mission ' + m.id + ' complete: ' + m.title, { toast: !silent });
    if (m.id === 'M04') grantLegacyBonus(silent);
    if (m.id === 'M05') {
      scanner.grantItem('Ring Shard', 'reward-m05');
      if (!silent) toast('Reward: +1 Ring Shard from ZORP.', 'cyan');
    }
    if (m.id === 'M06') {
      scanner.grantItem('Holo Leaf', 'reward-m06');
      if (!silent) toast('Reward: +1 Holo Leaf, pressed from the sprite light.', 'cyan');
    }
  }

  // M15-C: retroactive catch-up XP is capped at 200 total, so an old
  // save that already finished M01-M06 does not jump straight to Lv 5
  // (M14-A behaviour: 725 mission XP + 500 veteran = 1225 XP, Lv 5).
  // The cap is a waterfall in mission order: M01 pays 50, M02 pays
  // 75, M03 pays the remaining 75 of its 100, M04 and the veteran
  // bonus pay 0. Missions are still marked done and item rewards
  // (M05 Ring Shard, M06 Holo Leaf) are still granted, only the
  // retroactive XP is capped. XP earned by real play is untouched,
  // and a mission completed live after the patch still pays full XP
  // through payReward, including the full 500 veteran on live M04.
  const CATCHUP_XP_CAP = 200;
  let catchUpPaid = 0;
  function payCatchUp(m) {
    const xp = MISSION_XP[m.id] || 50;
    const paid = Math.min(xp, Math.max(0, CATCHUP_XP_CAP - catchUpPaid));
    catchUpPaid += paid;
    if (paid > 0) awardXp(paid, 'Mission ' + m.id + ' complete: ' + m.title + ' (catch-up)', { toast: false });
    if (m.id === 'M04') {
      const vet = Math.max(0, CATCHUP_XP_CAP - catchUpPaid);
      catchUpPaid += Math.min(500, vet);
      grantLegacyBonus(true, vet);
    }
    if (m.id === 'M05') scanner.grantItem('Ring Shard', 'reward-m05');
    if (m.id === 'M06') scanner.grantItem('Holo Leaf', 'reward-m06');
  }

  // Silent catch-up for saves that predate M8: mark every mission whose
  // condition is already true, in order, with no toast. Runs once at load.
  function catchUp() {
    let changed = false;
    for (const m of MISSION_DEFS) {
      if (!done.includes(m.id) && m.check({ scanner })) {
        done.push(m.id);
        payCatchUp(m);
        changed = true;
      }
    }
    if (done.length >= MISSION_DEFS.length) complete = true;
    if (changed) save();
  }

  function update() {
    const cur = currentDef();
    if (!cur) {
      if (!complete) { complete = true; save(); }
      render();
      return;
    }
    if (cur.check({ scanner })) {
      done.push(cur.id);
      payReward(cur, false);
      toast('MISSION COMPLETE: ' + cur.title, 'gold');
      if (dom.sound) dom.sound('mission');
      const next = currentDef();
      if (next) {
        toast('NEW MISSION: ' + next.title + ' - ' + next.desc, 'cyan');
      } else {
        complete = true;
        toast('MISSION CHAIN COMPLETE', 'gold');
        toast(GATE_LINE, 'gold');
      }
      save();
    }
    render();
  }

  // Rendered into three places: the foot HUD mission row, the flight HUD
  // mission line, and the MISSIONS section of the Discovery Log.
  // M12-hud: a fourth place, the slim flight mission panel (left edge).
  // M14-C: a fifth place, the foot HUD OBJECTIVE row. It always shows
  // the active mission's own objective with its count, and hides once
  // the chain is complete. Before M14-C this row was a stale hardcoded
  // line ("Scan 3 anomalies") that scan.js also overwrote with generic
  // M6 text, so it never matched the active mission.
  let lastFoot = '';
  let lastFlight = '';
  let lastLogSig = '';
  let lastPanel = '';
  let lastObjective = null;
  function render() {
    const cur = currentDef();
    const idx = cur ? MISSION_DEFS.indexOf(cur) + 1 : MISSION_DEFS.length;
    const objText = complete
      ? ''
      : cur.objective + ' (' + cur.progress({ scanner }).split(' ')[0] + ')';
    if (objText !== lastObjective) {
      lastObjective = objText;
      if (dom.objective) {
        dom.objective.textContent = objText;
        dom.objective.style.display = complete ? 'none' : '';
        if (dom.objectiveLbl) dom.objectiveLbl.style.display = complete ? 'none' : '';
      }
    }
    const panelText = complete
      ? 'CHAIN COMPLETE|' + GATE_LINE + '|6/6'
      : 'MISSION M0' + idx + '/6|' + cur.title + '|' + cur.desc + '|' + cur.progress({ scanner });
    if (panelText !== lastPanel) {
      lastPanel = panelText;
      if (dom.flightMissionNum2) {
        if (complete) {
          dom.flightMissionNum2.textContent = '6/6';
          dom.flightMissionTitle2.textContent = 'CHAIN COMPLETE';
          dom.flightMissionDesc2.textContent = GATE_LINE;
          dom.flightMissionProg.textContent = '6/6';
          dom.flightMissionBar.style.width = '100%';
        } else {
          const prog = cur.progress({ scanner }).split('/');
          const pct = Math.round((+prog[0] / +prog[1]) * 100);
          dom.flightMissionNum2.textContent = 'M0' + idx + '/6';
          dom.flightMissionTitle2.textContent = cur.title;
          dom.flightMissionDesc2.textContent = cur.desc;
          dom.flightMissionProg.textContent = cur.progress({ scanner });
          dom.flightMissionBar.style.width = pct + '%';
        }
      }
    }
    const footText = complete
      ? 'CHAIN COMPLETE|' + GATE_LINE
      : 'MISSION M0' + idx + '/6|' + cur.title + '|' + cur.desc + ' (' + cur.progress({ scanner }) + ')';
    if (footText !== lastFoot) {
      lastFoot = footText;
      if (complete) {
        dom.missionNum.textContent = '6/6';
        dom.missionTitle.textContent = 'CHAIN COMPLETE';
        dom.missionTitle.classList.add('gold');
        dom.missionDesc.textContent = GATE_LINE;
      } else {
        dom.missionNum.textContent = 'M0' + idx + '/6';
        dom.missionTitle.textContent = cur.title;
        dom.missionTitle.classList.remove('gold');
        dom.missionDesc.textContent = cur.desc + ' (' + cur.progress({ scanner }) + ')';
      }
    }
    const flightText = complete
      ? 'MISSION CHAIN COMPLETE - The gate stirs.'
      : 'MISSION M0' + idx + '/6: ' + cur.title + ' (' + cur.progress({ scanner }) + ')';
    if (flightText !== lastFlight) {
      lastFlight = flightText;
      dom.flightMission.textContent = flightText;
    }
    const sig = done.join(',') + '|' + (complete ? '1' : '0') + '|' +
      (cur ? cur.progress({ scanner }) : '');
    if (sig !== lastLogSig) {
      lastLogSig = sig;
      let html = '';
      for (const m of MISSION_DEFS) {
        const isDone = done.includes(m.id);
        const isCur = cur && cur.id === m.id;
        const status = isDone ? 'DONE' : isCur ? 'CURRENT' : 'LOCKED';
        const cls = isDone ? 'done' : isCur ? 'current' : 'locked';
        html += '<div class="mission-row ' + cls + '">' +
          '<div class="mission-head"><span class="mission-id">' + m.id + '</span>' +
          '<span class="mission-title">' + m.title + '</span>' +
          '<span class="mission-status">' + status + '</span></div>' +
          '<div class="mission-desc">' + m.desc +
          (isCur ? ' (' + m.progress({ scanner }) + ')' : '') + '</div></div>';
      }
      if (complete) {
        html += '<div class="mission-row done gold-line"><div class="mission-desc">' +
          GATE_LINE + '</div></div>';
      }
      dom.logMissions.innerHTML = html;
    }
  }

  catchUp();
  render();

  return {
    update, render,
    getStatus: () => ({
      done: done.slice(),
      current: currentDef() ? currentDef().id : null,
      complete,
      currentProgress: currentDef() ? currentDef().progress({ scanner }) : null,
      lastToast,
    }),
    getDone: () => done.slice(),
    isComplete: () => complete,
  };
}
