// audio.js - M12f synthetic audio, Web Audio API only.
// No audio files, no network, no CDN. Every sound is built from
// OscillatorNode plus GainNode envelopes, so the game stays fully
// offline and deterministic. Volume is deliberately low and subtle.
// The AudioContext is created only from a user gesture (autoplay
// policy) and resumed on every later gesture. Mute persists in
// localStorage under bbh-muted. No em dashes anywhere.

// M15-C final mix pass (after M14-D): dialog was the one important cue
// below the audibility target (peak 0.094 post-master, 2.4x the engine
// bed, under the 0.10 / 2.5x bar), so it goes 0.11 to 0.13. The
// landing thump comes down a touch more (0.18 to 0.16, low 0.10 to
// 0.09) for stacking headroom. scanHi, ufo and boost each rise one
// notch (0.06 to 0.07, 0.08 to 0.09, 0.06 to 0.07) so the shimmer,
// the event cue and the boost sweep stay audible over the bed.
// Engine hum and master do not move: the bed already meets its target
// (max 0.046 raw, 0.039 post-master). Trigger logic untouched.
const MIX = {
  master: 0.85,
  uiClick: 0.10, scan: 0.15, scanHi: 0.07, collect: 0.14,
  discovery: 0.14, mission: 0.15, landing: 0.16, landingLow: 0.09,
  purchase: 0.08, deny: 0.09, dialog: 0.13, ufo: 0.09,
  warp: 0.12, warpLow: 0.07, boost: 0.07,
  engineBase: 0.014, engineSpeed: 0.020, engineBoost: 0.012,
};

const MUTE_KEY = 'bbh-muted';
const MAX_VOICES = 6;

// Voice budget: at most 6 one shot voices at once, extra plays are
// dropped instead of stacking. Nodes are stopped and disconnected
// on ended so a long session does not leak oscillators.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineGain = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineFreq = 0;
  let muted = false;
  let voices = 0;
  let dialogCount = 0;
  const played = [];

  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch (e) { /* storage unavailable, keep sound on */ }

  function log(name) {
    played.push({ name, at: Date.now() });
    if (played.length > 50) played.shift();
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MIX.master;
    master.connect(ctx.destination);
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 0.8;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sine';
    engineOsc2.frequency.value = 104;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(g2);
    g2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    return ctx;
  }

  // Call from a user gesture (click or key). Creates the context on
  // the first gesture and resumes it on later ones.
  function unlock() {
    const c = ensureCtx();
    if (!c) return false;
    if (c.state === 'suspended') c.resume();
    return true;
  }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : MIX.master, ctx.currentTime, 0.02);
    return muted;
  }
  function toggleMute() { return setMuted(!muted); }
  function isMuted() { return muted; }

  // One short oscillator voice with an attack and decay envelope.
  function tone(opts) {
    if (!ctx || voices >= MAX_VOICES) return false;
    const type = opts.type || 'sine';
    const freq = opts.freq || 440;
    const freqEnd = opts.freqEnd || null;
    const dur = opts.dur || 0.15;
    const vol = opts.vol || 0.12;
    const delay = opts.delay || 0;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    voices += 1;
    osc.onended = () => { voices -= 1; try { osc.disconnect(); g.disconnect(); } catch (e) { /* ignore */ } };
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    return true;
  }

  function notes(list, type, vol, step, dur) {
    list.forEach((f, i) => tone({ type, freq: f, dur: dur || 0.22, vol, delay: i * step }));
  }

  const SOUNDS = {
    uiClick() { tone({ type: 'square', freq: 740, freqEnd: 620, dur: 0.06, vol: MIX.uiClick }); },
    scan() {
      tone({ type: 'sine', freq: 280, freqEnd: 880, dur: 0.45, vol: MIX.scan });
      tone({ type: 'sine', freq: 560, freqEnd: 1320, dur: 0.4, vol: MIX.scanHi, delay: 0.05 });
    },
    collect() { notes([660, 990], 'sine', MIX.collect, 0.08, 0.14); },
    discovery() { notes([523, 659, 784], 'sine', MIX.discovery, 0.09, 0.28); },
    mission() { notes([392, 523, 659, 784], 'sine', MIX.mission, 0.11, 0.3); },
    landing() {
      tone({ type: 'sine', freq: 110, freqEnd: 38, dur: 0.7, vol: MIX.landing });
      tone({ type: 'sine', freq: 55, freqEnd: 30, dur: 0.5, vol: MIX.landingLow, delay: 0.05 });
    },
    purchase() { notes([880, 1318], 'square', MIX.purchase, 0.07, 0.13); },
    deny() { tone({ type: 'square', freq: 180, freqEnd: 140, dur: 0.12, vol: MIX.deny }); },
    dialog() {
      dialogCount += 1;
      tone({ type: 'sine', freq: dialogCount % 2 ? 520 : 560, dur: 0.07, vol: MIX.dialog });
    },
    ufo() { notes([380, 470, 560, 470], 'sine', MIX.ufo, 0.16, 0.2); },
    warp() {
      tone({ type: 'sine', freq: 180, freqEnd: 1200, dur: 1.2, vol: MIX.warp });
      tone({ type: 'sine', freq: 60, freqEnd: 90, dur: 1.2, vol: MIX.warpLow });
    },
    boost() { tone({ type: 'sawtooth', freq: 200, freqEnd: 900, dur: 0.5, vol: MIX.boost }); },
  };

  function play(name) {
    if (!SOUNDS[name]) return false;
    log(name);
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume();
    SOUNDS[name]();
    return true;
  }

  // Continuous engine hum. norm is 0..1 speed, boosting raises pitch
  // and level a little, active false fades the hum to silence (menu
  // and planet states). Call every frame from the main loop; the gain
  // and frequency move with setTargetAtTime so there are no clicks.
  function setEngine(norm, boosting, active) {
    if (!ctx) return;
    const n = Math.max(0, Math.min(1, norm || 0));
    const target = active ? MIX.engineBase + n * MIX.engineSpeed + (boosting ? MIX.engineBoost : 0) : 0;
    const freq = 48 + n * 55 + (boosting ? 30 : 0);
    engineFreq = freq;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.12);
    engineOsc2.frequency.setTargetAtTime(freq * 2, ctx.currentTime, 0.12);
    engineFilter.frequency.setTargetAtTime(320 + n * 500 + (boosting ? 300 : 0), ctx.currentTime, 0.15);
  }

  function getState() {
    return {
      ready: !!ctx,
      ctxState: ctx ? ctx.state : 'none',
      muted,
      voices,
      engineFreq: Math.round(engineFreq),
      engineOn: !!(ctx && engineGain && engineGain.gain.value > 0.001),
      played: played.slice(-12),
      mix: { ...MIX }, // M14-D: expose the mix table for verification
    };
  }

  return {
    unlock, play, setMuted, toggleMute, isMuted, setEngine, getState,
    getPlayed: () => played.slice(),
    sounds: Object.keys(SOUNDS),
  };
}
