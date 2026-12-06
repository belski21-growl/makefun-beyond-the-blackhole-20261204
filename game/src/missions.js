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

const MISSION_KEY = 'bbh-missions';
export const GATE_LINE = 'The gate stirs. Something old is waking.';

function hasDiscovery(scanner, id) {
  return scanner.getDiscoveries().some((d) => d.id === id);
}

export const MISSION_DEFS = [
  {
    id: 'M01', title: 'FIRST LIGHT',
    desc: 'Scan the Grand Departure Ring at Nexus Prime Central Spaceport.',
    check: (s) => hasDiscovery(s.scanner, 'nexus-ring'),
    progress: (s) => (hasDiscovery(s.scanner, 'nexus-ring') ? 1 : 0) + '/1',
  },
  {
    id: 'M02', title: 'FIELD HARVEST',
    desc: 'Collect 3 items from scanned targets, anywhere.',
    check: (s) => s.scanner.getInventory().length >= 3,
    progress: (s) => Math.min(3, s.scanner.getInventory().length) + '/3',
  },
  {
    id: 'M03', title: 'CHART THE VOID',
    desc: 'Land on Nexus Prime and Donutopia to reveal Hollowveil.',
    check: () => isHollowUnlocked(),
    progress: () => ((hasLanded('nexus') ? 1 : 0) + (hasLanded('donut') ? 1 : 0)) + '/2',
  },
  {
    id: 'M04', title: 'THE FIRST GATE',
    desc: 'Scan THE FIRST GATE at Hollowveil Ruined Spire.',
    check: (s) => hasDiscovery(s.scanner, 'first-gate'),
    progress: (s) => (hasDiscovery(s.scanner, 'first-gate') ? 1 : 0) + '/1',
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

  // Silent catch-up for saves that predate M8: mark every mission whose
  // condition is already true, in order, with no toast. Runs once at load.
  function catchUp() {
    let changed = false;
    for (const m of MISSION_DEFS) {
      if (!done.includes(m.id) && m.check({ scanner })) {
        done.push(m.id);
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
  let lastFoot = '';
  let lastFlight = '';
  let lastLogSig = '';
  let lastPanel = '';
  function render() {
    const cur = currentDef();
    const idx = cur ? MISSION_DEFS.indexOf(cur) + 1 : MISSION_DEFS.length;
    const panelText = complete
      ? 'CHAIN COMPLETE|' + GATE_LINE + '|4/4'
      : 'MISSION M0' + idx + '/4|' + cur.title + '|' + cur.desc + '|' + cur.progress({ scanner });
    if (panelText !== lastPanel) {
      lastPanel = panelText;
      if (dom.flightMissionNum2) {
        if (complete) {
          dom.flightMissionNum2.textContent = '4/4';
          dom.flightMissionTitle2.textContent = 'CHAIN COMPLETE';
          dom.flightMissionDesc2.textContent = GATE_LINE;
          dom.flightMissionProg.textContent = '4/4';
          dom.flightMissionBar.style.width = '100%';
        } else {
          const prog = cur.progress({ scanner }).split('/');
          const pct = Math.round((+prog[0] / +prog[1]) * 100);
          dom.flightMissionNum2.textContent = 'M0' + idx + '/4';
          dom.flightMissionTitle2.textContent = cur.title;
          dom.flightMissionDesc2.textContent = cur.desc;
          dom.flightMissionProg.textContent = cur.progress({ scanner });
          dom.flightMissionBar.style.width = pct + '%';
        }
      }
    }
    const footText = complete
      ? 'CHAIN COMPLETE|' + GATE_LINE
      : 'MISSION M0' + idx + '/4|' + cur.title + '|' + cur.desc + ' (' + cur.progress({ scanner }) + ')';
    if (footText !== lastFoot) {
      lastFoot = footText;
      if (complete) {
        dom.missionNum.textContent = '4/4';
        dom.missionTitle.textContent = 'CHAIN COMPLETE';
        dom.missionTitle.classList.add('gold');
        dom.missionDesc.textContent = GATE_LINE;
      } else {
        dom.missionNum.textContent = 'M0' + idx + '/4';
        dom.missionTitle.textContent = cur.title;
        dom.missionTitle.classList.remove('gold');
        dom.missionDesc.textContent = cur.desc + ' (' + cur.progress({ scanner }) + ')';
      }
    }
    const flightText = complete
      ? 'MISSION CHAIN COMPLETE - The gate stirs.'
      : 'MISSION M0' + idx + '/4: ' + cur.title + ' (' + cur.progress({ scanner }) + ')';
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
