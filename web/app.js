/* ==========================================================================
   1. 确定性 PRNG (Mulberry32) —— 确保同一个 Seed 每次合成波形 100% 一致
   ========================================================================== */
function createSeededRandom(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let activeRandom = Math.random;
const rnd = (min, max) => min + activeRandom() * (max - min);
const pick = arr => arr[Math.floor(activeRandom() * arr.length)];
const chance = probability => activeRandom() < probability;

/* ==========================================================================
   2. 游戏类型与音效预设 —— 数据来自 config/game-presets.js
      新增游戏类型或音效只改配置文件，页面结构与渲染逻辑不用动。
   ========================================================================== */
const GAME_PRESET_CONFIG = window.GAMESO_GAME_PRESETS || {};
const GAME_TYPES = Array.isArray(GAME_PRESET_CONFIG.gameTypes) ? GAME_PRESET_CONFIG.gameTypes : [];
let activeGameType = GAME_TYPES.find(t => t.id === GAME_PRESET_CONFIG.defaultType) || GAME_TYPES[0] || null;
let EVENT_GROUPS = activeGameType && Array.isArray(activeGameType.groups) ? activeGameType.groups : [];
const ALL_EVENT_GROUPS = GAME_TYPES.flatMap(t => (Array.isArray(t.groups) ? t.groups : []));
const JINGLE_PRESETS = Array.isArray(window.GAMESO_JINGLES) ? window.GAMESO_JINGLES : [];

function findEvent(id) {
  for (const g of ALL_EVENT_GROUPS) {
    const ev = (g.events || []).find(e => e.id === id);
    if (ev) return { group: g, ev };
  }
  const group = EVENT_GROUPS[0] || ALL_EVENT_GROUPS[0];
  if (group && group.events && group.events[0]) return { group, ev: group.events[0] };
  return { group: { id: "combat", label: "战斗 Combat", color: "#D68A54", events: [] }, ev: { id: "attack", label: "普通攻击", vibes: [], genParams: () => ({}) } };
}

/* ==========================================================================
   3. 确定性 JSFXR PCM 合成引擎
   ========================================================================== */
const BASE_RATE = 44100;
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function synthesizeJSFXR(raw, mod, seed) {
  const rand = createSeededRandom(seed);
  const p = { ...raw };
  p.baseFreq = Math.min(0.95, Math.max(0.06, p.baseFreq * mod.pitch));
  p.sustain = Math.max(0.01, p.sustain * mod.len);
  p.decay = Math.max(0.06, p.decay * mod.len);
  const grit = mod.grit / 100;
  p.punch = Math.min(0.95, p.punch * (0.5 + grit));
  if (grit > 0.78 && p.wave === 2) p.wave = 0;

  const envAtk = Math.floor(p.attack * p.attack * 60000);
  const envSus = Math.floor(p.sustain * p.sustain * 100000);
  const envDec = Math.floor(p.decay * p.decay * 100000);
  const totalSamples = Math.min(BASE_RATE * 1.4, Math.max(2200, envAtk + envSus + envDec));
  const buffer = new Float32Array(totalSamples);

  let fperiod = 100.0 / (p.baseFreq * p.baseFreq + 0.001);
  let fmaxperiod = p.minFreq > 0 ? (100.0 / (p.minFreq * p.minFreq + 0.001)) : 1e9;
  let fslide = 1.0 - Math.pow(p.slide, 3.0) * 0.01;
  let fdslide = -Math.pow(p.deltaSlide, 3.0) * 0.000001;
  let squareDuty = 0.5 - p.duty * 0.5;
  let squareSlide = -p.dutySweep * 0.00005;
  let arpMod = p.arpMod >= 0 ? (1.0 - Math.pow(p.arpMod, 2.0) * 0.9) : (1.0 + Math.pow(p.arpMod, 2.0) * 10.0);
  let arpTime = 0, arpLimit = p.arpSpeed > 0 ? Math.floor(Math.pow(1.0 - p.arpSpeed, 2.0) * 20000 + 32) : 0;
  let vibPhase = 0, vibSpeed = Math.pow(p.vibSpeed, 2.0) * 0.01, vibAmp = p.vibDepth * 0.5;

  let fltp = 0, fltdp = 0, fltw = Math.pow(p.lpFilter, 3.0) * 0.1;
  let fltdmp = Math.min(0.8, 5.0 / (1.0 + Math.pow(0.25 + grit * 0.45, 2.0) * 20.0) * (0.01 + fltw));
  let flthp = Math.pow(p.hpFilter, 2.0) * 0.1, fltphp = 0;

  const phaserBuf = new Float32Array(1024);
  let phaserPos = 0, fphase = Math.pow(p.phaser, 2.0) * 1020.0 * (p.phaser < 0 ? -1 : 1);
  let fdphase = Math.pow(p.phaserSweep, 2.0) * (p.phaserSweep < 0 ? -1 : 1);

  let repTime = 0, repLimit = p.repeat > 0 ? Math.floor(Math.pow(1.0 - p.repeat, 2.0) * 20000 + 32) : 0;
  const noiseBuf = new Float32Array(32);
  for (let i = 0; i < 32; i++) noiseBuf[i] = rand() * 2 - 1;

  let phase = 0, maxPeak = 0.0001, clippedCount = 0;

  for (let i = 0; i < totalSamples; i++) {
    if (repLimit > 0 && ++repTime >= repLimit) {
      repTime = 0; fperiod = 100.0 / (p.baseFreq * p.baseFreq + 0.001);
      fslide = 1.0 - Math.pow(p.slide, 3.0) * 0.01; arpTime = 0;
    }
    if (arpLimit > 0 && ++arpTime >= arpLimit) { arpLimit = 0; fperiod *= arpMod; }

    fslide += fdslide; fperiod *= fslide;
    if (fperiod > fmaxperiod) fperiod = fmaxperiod;
    if (fperiod < 8) fperiod = 8;

    let rfperiod = fperiod;
    if (vibAmp > 0) { vibPhase += vibSpeed; rfperiod = fperiod * (1.0 + Math.sin(vibPhase) * vibAmp); }
    const period = Math.max(8, Math.floor(rfperiod));
    squareDuty = Math.min(0.5, Math.max(0.05, squareDuty + squareSlide));

    let envVol = 0;
    if (i < envAtk) envVol = i / Math.max(1, envAtk);
    else if (i < envAtk + envSus) envVol = 1.0 + (1.0 - (i - envAtk) / Math.max(1, envSus)) * 2.0 * p.punch;
    else envVol = Math.max(0, 1.0 - (i - envAtk - envSus) / Math.max(1, envDec));

    fphase += fdphase;
    const iphase = Math.min(1023, Math.abs(Math.floor(fphase)));

    let ssample = 0;
    for (let si = 0; si < 8; si++) {
      if (++phase >= period) {
        phase %= period;
        if (p.wave === 3) for (let n = 0; n < 32; n++) noiseBuf[n] = rand() * 2 - 1;
      }
      const fp = phase / period;
      let sample = 0;
      if (p.wave === 0) sample = fp < squareDuty ? 0.5 : -0.5;
      else if (p.wave === 1) sample = 1.0 - fp * 2.0;
      else if (p.wave === 2) sample = Math.sin(fp * Math.PI * 2.0);
      else if (p.wave === 3) sample = noiseBuf[Math.floor(fp * 32) & 31];
      else sample = 1.0 - 4.0 * Math.abs(Math.round(fp - 0.25) - (fp - 0.25));

      const pp = fltp;
      fltw = Math.min(0.1, Math.max(0.001, fltw));
      if (p.lpFilter < 0.99) { fltdp += (sample - fltp) * fltw; fltdp -= fltdp * fltdmp; }
      else { fltp = sample; fltdp = 0; }
      fltp += fltdp; fltphp += fltp - pp; fltphp -= fltphp * flthp;
      sample = fltphp;

      phaserBuf[phaserPos & 1023] = sample;
      if (iphase > 0) sample += phaserBuf[(phaserPos - iphase + 1024) & 1023];
      phaserPos = (phaserPos + 1) & 1023;
      ssample += sample * envVol;
    }

    let out = (ssample / 8.0) * 0.44;
    if (out > 0.86) out = 0.86 + (out - 0.86) * 0.18;
    if (out < -0.86) out = -0.86 + (out + 0.86) * 0.18;
    if (Math.abs(out) >= 0.98) clippedCount++;
    out = Math.max(-0.95, Math.min(0.95, out));
    buffer[i] = out;
    if (Math.abs(out) > maxPeak) maxPeak = Math.abs(out);
  }

  return {
    samples: buffer,
    sampleCount: totalSamples,
    duration: totalSamples / BASE_RATE,
    peakDb: (20 * Math.log10(maxPeak)).toFixed(1),
    clipped: clippedCount
  };
}

function encodeCustomWAV(samples, targetRate, bitDepth, gainDb) {
  const ratio = BASE_RATE / targetRate;
  const outLen = Math.floor(samples.length / ratio);
  const gainLinear = Math.pow(10, gainDb / 20);
  const bytesPerSample = bitDepth / 8;
  const buf = new ArrayBuffer(44 + outLen * bytesPerSample);
  const view = new DataView(buf);
  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + outLen * bytesPerSample, true);
  writeStr(8, "WAVE"); writeStr(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true); view.setUint32(28, targetRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true); view.setUint16(34, bitDepth, true);
  writeStr(36, "data"); view.setUint32(40, outLen * bytesPerSample, true);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    const srcIdx = Math.min(samples.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, samples[srcIdx] * gainLinear));
    if (bitDepth === 8) { view.setUint8(offset, Math.round((s * 0.5 + 0.5) * 255)); offset += 1; }
    else { view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true); offset += 2; }
  }
  return new Blob([view], { type: "audio/wav" });
}

function playCachedPCM(samples) {
  ensureAudio();
  const audioBuf = audioCtx.createBuffer(1, samples.length, BASE_RATE);
  audioBuf.getChannelData(0).set(samples);
  const src = audioCtx.createBufferSource();
  src.buffer = audioBuf;
  src.connect(audioCtx.destination);
  src.start();
  animateOscilloscope((samples.length / BASE_RATE) * 1000);
}

/* ==========================================================================
   3.1 游戏彩蛋：原创方波序列合成
   ========================================================================== */
function getJingleById(id) {
  return JINGLE_PRESETS.find(item => item.id === id) || null;
}

function detectJingle(text) {
  const raw = String(text || "").trim().toLowerCase();
  if (!raw) return null;
  const compact = raw.replace(/[\s，。！？!?、,.]/g, "");
  for (const preset of JINGLE_PRESETS) {
    if ((preset.exact || []).some(word => compact === String(word).toLowerCase())) return preset;
    if ((preset.keywords || []).some(word => raw.includes(String(word).toLowerCase()))) return preset;
  }
  return null;
}

function clearJingleState() {
  state.jingleId = null;
  state.jingleLabel = "";
  state.jingleNotes = null;
}

function setJingleState(preset, notesOverride = null) {
  state.jingleId = preset ? preset.id : null;
  state.jingleLabel = preset ? (preset.label || preset.id) : "";
  state.jingleNotes = preset ? (Array.isArray(notesOverride) ? notesOverride : preset.notes) : null;
}

function synthesizeJingle(notes) {
  const list = Array.isArray(notes)
    ? notes.filter(note => note && Number.isFinite(note.freq) && Number.isFinite(note.dur) && note.dur > 0)
    : [];
  const safe = list.length ? list : [{ freq: 523.25, dur: 0.25 }];
  const totalDuration = safe.reduce((sum, note) => sum + note.dur, 0);
  const totalSamples = Math.max(1, Math.ceil(totalDuration * BASE_RATE));
  const buffer = new Float32Array(totalSamples);
  let offset = 0;

  for (const note of safe) {
    const len = Math.max(1, Math.floor(note.dur * BASE_RATE));
    const attack = Math.max(1, Math.floor(0.004 * BASE_RATE));
    const release = Math.max(1, Math.floor(Math.min(0.05, note.dur * 0.45) * BASE_RATE));
    // duty 决定音色：0.5 是空心圆润，0.25 是明亮干脆，0.125 是细薄尖锐
    const duty = Number.isFinite(note.duty) ? Math.min(0.5, Math.max(0.05, note.duty)) : 0.5;
    const vol = Number.isFinite(note.vol) ? Math.min(1, Math.max(0.1, note.vol)) : 1;
    for (let i = 0; i < len && offset + i < totalSamples; i++) {
      const phase = ((i / BASE_RATE) * note.freq) % 1;
      const square = phase < duty ? 1 : -1;
      let env = 1;
      if (i < attack) env = i / attack;
      else if (i > len - release) env = Math.max(0, (len - i) / release);
      env *= 1 - 0.12 * (i / len);
      buffer[offset + i] = square * env * vol;
    }
    offset += len;
  }

  let peak = 0;
  for (let i = 0; i < buffer.length; i++) peak = Math.max(peak, Math.abs(buffer[i]));
  const gain = peak > 0 ? 0.82 / peak : 1;
  let clipped = 0;
  let maxPeak = 0.0001;
  for (let i = 0; i < buffer.length; i++) {
    let sample = buffer[i] * gain;
    if (sample > 0.86) sample = 0.86 + (sample - 0.86) * 0.18;
    if (sample < -0.86) sample = -0.86 + (sample + 0.86) * 0.18;
    if (Math.abs(sample) >= 0.98) clipped++;
    sample = Math.max(-0.95, Math.min(0.95, sample));
    buffer[i] = sample;
    if (Math.abs(sample) > maxPeak) maxPeak = Math.abs(sample);
  }

  return {
    samples: buffer,
    sampleCount: buffer.length,
    duration: buffer.length / BASE_RATE,
    peakDb: (20 * Math.log10(maxPeak)).toFixed(1),
    clipped
  };
}

function playJingle(preset, text) {
  if (!preset) return;
  cancelPendingTune();
  setJingleState(preset);
  state.seed = 0;
  state.variantNum += 1;
  state.mod = { pitch: 1.0, grit: 10, len: 1.0 };
  state.currentAudio = synthesizeJingle(preset.notes);
  computeCachedWaveformBars(state.currentAudio.samples);
  syncSliders();
  updateTelemetryUI();
  updateStatusPill();
  document.getElementById("aiPromptInput").value = text;
  syncAiClear();
  flashAiBanner(`✦ ${preset.tip}`);
  document.getElementById("agentStep1").textContent = `策划 Agent：识别游戏彩蛋「${preset.label}」`;
  document.getElementById("agentStep2").textContent = `合成 Agent：${preset.notes.length} 音符方波序列 · 本地即时合成`;
  playCachedPCM(state.currentAudio.samples);
  triggerStageAnim(preset.anim || "powerup");
}

function restoreJingle(bound, ev, shouldPlay = true) {
  const preset = getJingleById(bound.jingleId);
  const notes = (preset && preset.notes) || (Array.isArray(bound.jingleNotes) ? bound.jingleNotes : null);
  if (!notes || !notes.length) return false;
  setJingleState(preset || { id: bound.jingleId, label: bound.jingleLabel || "游戏彩蛋" }, notes);
  state.seed = 0;
  state.variantNum = 1;
  state.mod = { pitch: 1.0, grit: 10, len: 1.0 };
  state.currentAudio = synthesizeJingle(notes);
  computeCachedWaveformBars(state.currentAudio.samples);
  syncSliders();
  updateTelemetryUI();
  updateStatusPill();
  document.getElementById("currentEventTitle").textContent = ev.label;
  document.getElementById("aiParseBanner").textContent = `✦ 已恢复「${ev.label}」选用的 RPG 旋律：${state.jingleLabel}`;
  renderVibeChips(ev.vibes);
  renderEventTree();
  if (shouldPlay) {
    playCachedPCM(state.currentAudio.samples);
    triggerStageAnim((preset && preset.anim) || "powerup");
  }
  return true;
}

/* ==========================================================================
   4. 状态管理
   ========================================================================== */
const DEFAULT_EVENT_ID = (EVENT_GROUPS[0] && EVENT_GROUPS[0].events[0]) ? EVENT_GROUPS[0].events[0].id : "attack";

const state = {
  selectedEventId: DEFAULT_EVENT_ID,
  variantNum: 1,
  seed: 4092,
  baseParams: null,
  mod: { pitch: 1.0, grit: 60, len: 1.0 },
  exportSpec: { rate: 44100, bit: 16, gainDb: 0 },
  currentAudio: null,
  cachedBars: [],
  mp: 100,
  mpMax: 100,
  mpRegenPauseUntil: 0,
  playerHp: 100,
  playerHpMax: 100,
  enemyMp: 100,
  enemyMpMax: 100,
  enemyHpMax: 100,
  enemyMpRegenPauseUntil: 0,
  jingleId: null,
  jingleLabel: "",
  jingleNotes: null,
  boundMap: {},
  anim: { active: false, type: "attack", t: 0, enemyHp: 100, floatText: "" }
};

const BOUND_STORAGE_KEY = "gameso_bound_pack_v1";

function saveBoundMap() {
  try {
    localStorage.setItem(BOUND_STORAGE_KEY, JSON.stringify(state.boundMap));
  } catch (err) {}
}

function loadBoundMap() {
  try {
    const raw = localStorage.getItem(BOUND_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    const restored = {};
    const knownIds = new Set(ALL_EVENT_GROUPS.flatMap(group => (group.events || []).map(ev => ev.id)));
    for (const [id, entry] of Object.entries(data)) {
      if (!knownIds.has(id)) continue; // 配置里已删除的动作不再恢复，避免导出时回退成别的音效
      if (!entry || typeof entry !== "object") continue;
      if (entry.jingleId) {
        const preset = getJingleById(entry.jingleId);
        const notes = (preset && preset.notes) || (Array.isArray(entry.jingleNotes) ? entry.jingleNotes : null);
        if (!notes || !notes.length) continue;
        restored[id] = {
          jingleId: entry.jingleId,
          jingleLabel: entry.jingleLabel || (preset && preset.label) || entry.jingleId,
          jingleNotes: notes
        };
        continue;
      }
      if (!entry.baseParams || typeof entry.baseParams !== "object") continue;
      restored[id] = {
        baseParams: { ...entry.baseParams },
        mod: { pitch: 1.0, grit: 60, len: 1.0, ...(entry.mod || {}) },
        seed: Number.isFinite(entry.seed) ? entry.seed : 4092
      };
    }
    state.boundMap = restored;
  } catch (err) {
    state.boundMap = {};
  }
}

/* ==========================================================================
   5. 锁死波形示波器
   ========================================================================== */
function computeCachedWaveformBars(samples) {
  const barCount = 86;
  const step = Math.floor(samples.length / barCount);
  const bars = [];
  for (let i = 0; i < barCount; i++) {
    let peak = 0;
    const base = i * step;
    for (let j = 0; j < step; j += 4) {
      const v = Math.abs(samples[base + j] || 0);
      if (v > peak) peak = v;
    }
    bars.push(peak);
  }
  state.cachedBars = bars;
}

function drawOscilloscope(progress = 0) {
  const canvas = document.getElementById("waveformCanvas");
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = "#20322A"; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

  const bars = state.cachedBars;
  if (!bars.length) return;
  const barW = 3, gap = 2;
  const startX = Math.floor((w - bars.length * (barW + gap)) / 2);

  bars.forEach((peak, i) => {
    const bh = Math.max(2, peak * (h - 12));
    const x = startX + i * (barW + gap);
    const y = (h - bh) / 2;
    ctx.fillStyle = (i / bars.length) <= progress ? "#F2D36B" : "#5CE5A5";
    ctx.fillRect(x, y, barW, bh);
  });
}

let scopeRaf = null;
function animateOscilloscope(ms) {
  if (scopeRaf) cancelAnimationFrame(scopeRaf);
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / Math.max(80, ms));
    drawOscilloscope(p);
    if (p < 1) scopeRaf = requestAnimationFrame(tick);
    else setTimeout(() => drawOscilloscope(0), 140);
  }
  scopeRaf = requestAnimationFrame(tick);
}

/* ==========================================================================
   6. Hi-Bit (32-Bit 现代精致像素风) 互动舞台渲染 (464 x 256, 基准密度 p = 2)
   ========================================================================== */
function drawHiBitCastle(ctx, x, y, now) {
  const p = 2;
  // 主堡垒与双侧箭塔
  ctx.fillStyle = "#8FA897";
  ctx.fillRect(x + 14*p, y + 16*p, 36*p, 48*p);
  ctx.fillRect(x, y + 6*p, 16*p, 58*p);
  ctx.fillRect(x + 48*p, y + 6*p, 16*p, 58*p);
  // 中央高塔
  ctx.fillStyle = "#7B9684";
  ctx.fillRect(x + 22*p, y - 6*p, 20*p, 24*p);
  // 墙垛与阴影层
  ctx.fillStyle = "#6B8674";
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x + i*4*p, y + 2*p, 2*p, 4*p);
    ctx.fillRect(x + (48 + i*4)*p, y + 2*p, 2*p, 4*p);
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(x + (22 + i*4)*p, y - 10*p, 2*p, 4*p);
  }
  // 塔楼受光高光边
  ctx.fillStyle = "#B4CCB9";
  ctx.fillRect(x, y + 6*p, 2*p, 58*p);
  ctx.fillRect(x + 48*p, y + 6*p, 2*p, 58*p);
  ctx.fillRect(x + 22*p, y - 6*p, 2*p, 22*p);
  // 暖色微光箭窗
  ctx.fillStyle = "#2E3F36";
  ctx.fillRect(x + 6*p, y + 18*p, 4*p, 9*p);
  ctx.fillRect(x + 54*p, y + 18*p, 4*p, 9*p);
  ctx.fillRect(x + 30*p, y + 6*p, 4*p, 10*p);
  ctx.fillStyle = "#F5D97E";
  ctx.fillRect(x + 7*p, y + 20*p, 2*p, 5*p);
  ctx.fillRect(x + 55*p, y + 20*p, 2*p, 5*p);
  ctx.fillRect(x + 31*p, y + 8*p, 2*p, 6*p);
  // 城堡旗杆与随风摆动的红旗
  const wave = Math.sin(now / 210) > 0 ? p : 0;
  ctx.fillStyle = "#3E4E46";
  ctx.fillRect(x + 31*p, y - 22*p, p, 12*p);
  ctx.fillStyle = "#D66858";
  ctx.fillRect(x + 32*p, y - 22*p, 8*p, 5*p);
  ctx.fillRect(x + 38*p, y - 21*p + wave, 6*p, 4*p);
  ctx.fillStyle = "#A9483B";
  ctx.fillRect(x + 32*p, y - 18*p, 6*p, p);
}

function drawHiBitCloud(ctx, x, y, s) {
  ctx.fillStyle = "rgba(255, 253, 245, 0.92)";
  ctx.fillRect(x + s*3, y, s*5, s);
  ctx.fillRect(x + s*2, y + s, s*8, s);
  ctx.fillRect(x + s, y + s*2, s*11, s*1.5);
  ctx.fillRect(x, y + s*3.5, s*13, s*1.5);
  // 底部暖灰立体暗部
  ctx.fillStyle = "#D4E4D6";
  ctx.fillRect(x + s, y + s*5, s*11, s);
  ctx.fillStyle = "#C3D6C6";
  ctx.fillRect(x + s*2, y + s*6, s*9, s*0.6);
}

function drawHiBitPineTree(ctx, x, y, scale) {
  const p = scale;
  // 树干 + 描边
  ctx.fillStyle = "#2E251F";
  ctx.fillRect(x + 4*p, y + 13*p, 4*p, 5*p);
  ctx.fillStyle = "#6B4E3B";
  ctx.fillRect(x + 4.5*p, y + 13*p, 3*p, 5*p);
  // 三层针叶暗部
  ctx.fillStyle = "#3C6247";
  ctx.fillRect(x + 4*p, y, 4*p, 3*p);
  ctx.fillRect(x + 2*p, y + 3*p, 8*p, 4*p);
  ctx.fillRect(x, y + 7*p, 12*p, 6*p);
  // 左侧受光高光面
  ctx.fillStyle = "#5B8E67";
  ctx.fillRect(x + 4*p, y, 2*p, 3*p);
  ctx.fillRect(x + 2*p, y + 3*p, 4*p, 4*p);
  ctx.fillRect(x, y + 7*p, 6*p, 6*p);
  // 顶部亮绿高光点缀
  ctx.fillStyle = "#7CB385";
  ctx.fillRect(x + 4*p, y, p, 2*p);
  ctx.fillRect(x + 2*p, y + 3*p, 2*p, 2*p);
  ctx.fillRect(x + p, y + 7*p, 2*p, 2*p);
}

function drawHiBitFence(ctx, x, y) {
  const p = 2;
  ctx.fillStyle = "#5A4434";
  ctx.fillRect(x, y + 3*p, 34*p, 2*p);
  ctx.fillRect(x, y + 8*p, 34*p, 2*p);
  for (let i = 0; i < 4; i++) {
    const px = x + i * 10 * p;
    ctx.fillStyle = "#38291F";
    ctx.fillRect(px, y, 4*p, 12*p);
    ctx.fillStyle = "#7C5E48";
    ctx.fillRect(px + p, y + p, 2*p, 11*p);
    ctx.fillStyle = "#9C7A60";
    ctx.fillRect(px + p, y + p, p, 10*p);
  }
}

function drawHiBitKnight(ctx, x, y, opts = {}) {
  const p = 2; // Hi-Bit 双倍精度像素单位
  const w = 14 * p, h = 21 * p;
  ctx.save();
  ctx.translate(x + w / 2, y + h);
  ctx.scale(opts.scaleX || 1, opts.scaleY || 1);
  ctx.translate(-w / 2, -h);

  // 1. 地面接触软影
  ctx.fillStyle = "rgba(28, 42, 35, 0.24)";
  ctx.fillRect(p, h - p, 12*p, 2*p);

  // 2. 飘动红色披风（深色描边 + 双层明暗）
  ctx.fillStyle = "#1E2A24";
  ctx.fillRect(-2*p, 6*p, 5*p, 12*p);
  ctx.fillStyle = opts.hurt ? "#FFFFFF" : "#C85548";
  ctx.fillRect(-p, 7*p, 3*p, 10*p);
  ctx.fillStyle = opts.hurt ? "#FFD6D1" : "#96392F";
  ctx.fillRect(-p, 13*p, 3*p, 4*p);

  // 3. 角色主体 1px 深色轮廓描边 (#1E2A24)
  ctx.fillStyle = "#1E2A24";
  ctx.fillRect(2*p, 2*p, 9*p, 17*p);
  ctx.fillRect(4*p, 0, 5*p, 2*p); // 头盔羽饰描边

  // 4. 头盔红缨（随动作微晃）
  ctx.fillStyle = "#D65A4C";
  ctx.fillRect(4*p, p, 5*p, 2*p);
  ctx.fillRect(2*p, 0, 3*p, p);

  // 5. 精钢头盔（三层金属明暗 + 护目缝）
  ctx.fillStyle = opts.hurt ? "#FFFFFF" : "#6F837C";
  ctx.fillRect(3*p, 3*p, 7*p, 6*p);
  ctx.fillStyle = opts.hurt ? "#FFFFFF" : "#9DB2AA"; // 顶部高光
  ctx.fillRect(4*p, 3*p, 4*p, 2*p);
  ctx.fillStyle = "#CBDCD5";
  ctx.fillRect(5*p, 3*p, 2*p, p);
  ctx.fillStyle = "#18221D"; // 护目缝
  ctx.fillRect(7*p, 5*p, 3*p, 2*p);
  ctx.fillStyle = "#5CE5A5"; // 眼神微光
  ctx.fillRect(8*p, 5*p, p, p);

  // 6. 翡翠战甲 + 肩甲 + 金色腰带
  ctx.fillStyle = opts.hurt ? "#FF7066" : "#448267";
  ctx.fillRect(3*p, 9*p, 7*p, 6*p);
  ctx.fillStyle = opts.hurt ? "#FFA69E" : "#6BB895"; // 胸甲高光
  ctx.fillRect(5*p, 10*p, 4*p, 3*p);
  // 金属肩甲
  ctx.fillStyle = "#8DA29A";
  ctx.fillRect(2*p, 9*p, 3*p, 3*p);
  ctx.fillStyle = "#C4D6CF";
  ctx.fillRect(2*p, 9*p, 2*p, p);
  // 金色腰带与扣环
  ctx.fillStyle = "#D9A738";
  ctx.fillRect(3*p, 14*p, 7*p, p);
  ctx.fillStyle = "#FFF0A6";
  ctx.fillRect(6*p, 14*p, 2*p, p);

  // 7. 战靴与腿部
  ctx.fillStyle = "#284237";
  ctx.fillRect(3*p, 15*p, 3*p, 4*p);
  ctx.fillRect(7*p, 15*p, 3*p, 4*p);
  ctx.fillStyle = "#4A695B";
  ctx.fillRect(3*p, 18*p, 3*p, p);
  ctx.fillRect(7*p, 18*p, 3*p, p);

  // 8. Hi-Bit 骑士长剑 + 双层新月像素剑气
  if (opts.slash) {
    // 剑身横劈
    ctx.fillStyle = "#1E2A24";
    ctx.fillRect(10*p, 10*p, 13*p, 4*p);
    ctx.fillStyle = "#D9A738";
    ctx.fillRect(10*p, 9*p, 2*p, 6*p); // 金色护手
    ctx.fillStyle = "#CFD9DC";
    ctx.fillRect(12*p, 11*p, 10*p, 2*p);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(12*p, 11*p, 9*p, p); // 剑刃高光

    // 双层新月剑气弧光
    ctx.fillStyle = "rgba(92, 229, 165, 0.55)";
    ctx.fillRect(19*p, 2*p, 5*p, 2*p);
    ctx.fillRect(22*p, 4*p, 4*p, 12*p);
    ctx.fillRect(19*p, 16*p, 5*p, 2*p);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(20*p, 3*p, 3*p, p);
    ctx.fillRect(23*p, 5*p, 2*p, 10*p);
    ctx.fillRect(20*p, 15*p, 3*p, p);
  } else {
    // 持剑待机（带护手、宝石剑柄与双色剑刃）
    ctx.fillStyle = "#1E2A24";
    ctx.fillRect(10*p, 2*p, 4*p, 12*p);
    ctx.fillStyle = "#C5D2D6";
    ctx.fillRect(11*p, 3*p, 2*p, 8*p);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(11*p, 3*p, p, 7*p); // 刃口高光
    ctx.fillStyle = "#E6B93D";
    ctx.fillRect(9*p, 11*p, 6*p, 2*p); // 金色护手
    ctx.fillStyle = "#8C4A32";
    ctx.fillRect(11*p, 13*p, 2*p, 2*p); // 剑柄
  }

  ctx.restore();
}

function drawHiBitSlime(ctx, x, y, bounce, isHit) {
  const p = 2;
  const sq = Math.round(Math.sin(bounce) * 1.5);
  const w = 13 * p, h = 10 * p;

  // 接触阴影
  ctx.fillStyle = "rgba(28, 42, 35, 0.22)";
  ctx.fillRect(x + p, y + h - p, 11*p, 2*p);

  // 1px 外描边 (#1A3327)
  ctx.fillStyle = "#1A3327";
  ctx.fillRect(x + 3*p, y + sq*p, 7*p, (9 - sq)*p);
  ctx.fillRect(x + p, y + (2 + sq)*p, 11*p, (7 - sq)*p);
  ctx.fillRect(x, y + (4 + sq)*p, 13*p, (5 - sq)*p);

  // 果冻主体
  ctx.fillStyle = isHit ? "#FFFFFF" : "#4FB286";
  ctx.fillRect(x + 3*p, y + (1 + sq)*p, 7*p, (7 - sq)*p);
  ctx.fillRect(x + p, y + (3 + sq)*p, 11*p, (5 - sq)*p);

  // 底部半透明深色果冻暗部
  ctx.fillStyle = isHit ? "#FFDAD6" : "#358763";
  ctx.fillRect(x + p, y + 7*p, 11*p, 2*p);

  // 左上方晶莹高光点
  ctx.fillStyle = isHit ? "#FFFFFF" : "#C4F7DF";
  ctx.fillRect(x + 3*p, y + (2 + sq)*p, 3*p, p);
  ctx.fillRect(x + 2*p, y + (3 + sq)*p, p, 2*p);

  // 表情眼睛
  ctx.fillStyle = "#16241D";
  if (isHit) {
    // 受击 >< 眼
    ctx.fillRect(x + 3*p, y + (4 + sq)*p, p, p);
    ctx.fillRect(x + 4*p, y + (5 + sq)*p, p, p);
    ctx.fillRect(x + 3*p, y + (6 + sq)*p, p, p);
    ctx.fillRect(x + 9*p, y + (4 + sq)*p, p, p);
    ctx.fillRect(x + 8*p, y + (5 + sq)*p, p, p);
    ctx.fillRect(x + 9*p, y + (6 + sq)*p, p, p);
  } else {
    ctx.fillRect(x + 4*p, y + (5 + sq)*p, p, 2*p);
    ctx.fillRect(x + 8*p, y + (5 + sq)*p, p, 2*p);
  }
}

function drawPixelBeam(ctx, x1, y1, x2, y2, color) {
  const steps = Math.max(8, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const x = Math.round(x1 + (x2 - x1) * k);
    const y = Math.round(y1 + (y2 - y1) * k);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 2, 2);
    if (i % 2 === 0) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawPixelFloatText(ctx, text, x, y, color) {
  ctx.font = "bold 13px 'Courier New', monospace";
  ctx.fillStyle = "#1E2A24";
  ctx.fillText(text, x - 1, y);
  ctx.fillText(text, x + 1, y);
  ctx.fillText(text, x, y - 1);
  ctx.fillText(text, x, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function renderStage(now) {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // 1. 暖日光晕天空渐变
  const sky = ctx.createLinearGradient(0, 0, 0, 210);
  sky.addColorStop(0, "#D9EFE1");
  sky.addColorStop(0.55, "#E7F4E6");
  sky.addColorStop(1, "#CBE3CE");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 464, 256);

  // 2. 斜射丁达尔暖日光束（增加森林氛围深度）
  ctx.save();
  ctx.fillStyle = "rgba(255, 251, 232, 0.24)";
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(130, 0); ctx.lineTo(250, 210); ctx.lineTo(110, 210);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(175, 0); ctx.lineTo(235, 0); ctx.lineTo(355, 210); ctx.lineTo(285, 210);
  ctx.fill();
  ctx.restore();

  let sx = 0, sy = 0;
  if (state.anim.active && (state.anim.type === "heavy" || state.anim.type === "hurt")) {
    sx = (Math.random() - 0.5) * 6; sy = (Math.random() - 0.5) * 5;
  }
  ctx.save(); ctx.translate(sx, sy);

  // 3. 双层远山剪影
  ctx.fillStyle = "#BDD8C1";
  ctx.beginPath();
  ctx.moveTo(0, 210); ctx.lineTo(76, 134); ctx.lineTo(165, 210);
  ctx.moveTo(135, 210); ctx.lineTo(248, 116); ctx.lineTo(360, 210);
  ctx.fill();

  ctx.fillStyle = "#A9C9AE";
  ctx.beginPath();
  ctx.moveTo(30, 210); ctx.lineTo(125, 150); ctx.lineTo(215, 210);
  ctx.moveTo(220, 210); ctx.lineTo(310, 146); ctx.lineTo(405, 210);
  ctx.fill();

  // 4. Hi-Bit 远景城堡与飘动红旗
  drawHiBitCastle(ctx, 324, 82, now);

  // 5. 立体像素云层
  const drift = Math.sin(now / 2800) * 6;
  drawHiBitCloud(ctx, 28 + drift, 46, 3);
  drawHiBitCloud(ctx, 188 - drift * 0.8, 34, 3.5);
  drawHiBitCloud(ctx, 280 + drift * 0.5, 58, 2.5);

  // 6. 中景像素松树林与木栅栏
  drawHiBitPineTree(ctx, 18, 156, 3);
  drawHiBitPineTree(ctx, 56, 168, 2.3);
  drawHiBitPineTree(ctx, 268, 164, 2.5);
  drawHiBitFence(ctx, 178, 186);

  // 7. 近景砖块泥土剖面 + 三层立体草皮 + 野花小草
  ctx.fillStyle = "#7D634E"; ctx.fillRect(0, 210, 464, 46);
  // 砖块泥土暗纹
  ctx.fillStyle = "#68503E";
  for (let gx = 0; gx < 464; gx += 28) {
    ctx.fillRect(gx + 2, 224, 22, 8);
    ctx.fillRect(gx + 14, 236, 20, 10);
    ctx.fillStyle = "#91755E";
    ctx.fillRect(gx + 2, 224, 22, 2); // 泥土砖块顶边高光
    ctx.fillStyle = "#68503E";
  }
  // 草皮顶层（高光草缘 + 主草层 + 草皮投影）
  ctx.fillStyle = "#63965B"; ctx.fillRect(0, 210, 464, 9);
  ctx.fillStyle = "#87BF7B"; ctx.fillRect(0, 210, 464, 3);
  ctx.fillStyle = "#43683E"; ctx.fillRect(0, 219, 464, 3);

  const sway = Math.sin(now / 420) > 0 ? 1 : 0;
  for (let gx = 12; gx < 464; gx += 36) {
    // 锯齿悬垂草叶
    ctx.fillStyle = "#63965B";
    ctx.fillRect(gx, 219, 6, 3);
    ctx.fillRect(gx + 16, 219, 4, 2);
    // 地面草丛与小花
    if (gx % 72 === 12) {
      ctx.fillStyle = "#52824B";
      ctx.fillRect(gx + sway, 205, 2, 5);
      ctx.fillRect(gx + 4, 206, 2, 4);
      ctx.fillStyle = "#F5CC5C";
      ctx.fillRect(gx + 2 + sway, 203, 3, 3);
    }
  }

  // 8. 角色与史莱姆动作演绎
  const idleBob = Math.sin(now / 340) > 0 ? 1 : 0;
  let heroX = 118, heroY = 168 + idleBob, enemyX = 304, enemyY = 190;
  let knightOpts = { slash: false, hurt: false, scaleX: 1, scaleY: 1 }, enemyHit = false;
  let giantSlime = null;

  if (state.anim.active) {
    const t = state.anim.t, type = state.anim.type;
    if (type === "attack") {
      heroX = 118 + Math.sin(t * Math.PI) * 136;
      knightOpts.slash = t > 0.24 && t < 0.74;
      enemyHit = t > 0.34 && t < 0.74;
      enemyX = 304 + (enemyHit ? 10 : 0);
      if (enemyHit) {
        ctx.fillStyle = "#FFF4B8";
        ctx.fillRect(enemyX - 6 - t*16, enemyY - 4 - t*12, 3, 3);
        ctx.fillRect(enemyX + 18 + t*14, enemyY - 8 - t*10, 3, 3);
      }
    } else if (type === "heavy") {
      heroX = 118 + Math.sin(t * Math.PI) * 126;
      knightOpts.slash = t > 0.2 && t < 0.76;
      enemyHit = t > 0.3 && t < 0.82;
      if (t > 0.28) {
        const r = (t - 0.28) * 58;
        ctx.fillStyle = "rgba(214, 138, 84, 0.45)";
        ctx.fillRect(enemyX + 12 - r, enemyY + 8 - r, r * 2, r * 2);
        ctx.fillStyle = "#FFE58F";
        ctx.fillRect(enemyX + 12 - r*0.6, enemyY + 8 - r*0.6, r * 1.2, r * 1.2);
      }
    } else if (type === "shoot") {
      const px = heroX + 28 + t * 176;
      ctx.fillStyle = "#1E2A24"; ctx.fillRect(px - 1, heroY + 15, 22, 6);
      ctx.fillStyle = "#E8C964"; ctx.fillRect(px, heroY + 16, 18, 4);
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(px + 12, heroY + 15, 7, 6);
      enemyHit = t > 0.76;
    } else if (type === "block") {
      ctx.fillStyle = "rgba(92, 229, 165, 0.35)";
      ctx.fillRect(heroX + 26, heroY - 4, 14, 44);
      ctx.fillStyle = "#67B491";
      ctx.fillRect(heroX + 30, heroY - 2, 6, 40);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(heroX + 32, heroY + 8, 3, 18);
    } else if (type === "jump") {
      heroX = 118; heroY = 168 - Math.sin(t * Math.PI) * 72;
      if (t < 0.14 || t > 0.86) { knightOpts.scaleX = 1.18; knightOpts.scaleY = 0.84; }
      else { knightOpts.scaleX = 0.92; knightOpts.scaleY = 1.1; }
      if (t < 0.35) {
        ctx.fillStyle = "rgba(255,254,248,0.85)";
        ctx.fillRect(heroX - 6 - t * 25, 204, 6, 5); ctx.fillRect(heroX + 26 + t * 25, 204, 6, 5);
      }
    } else if (type === "land") {
      heroX = 118; heroY = 168 + (t < 0.4 ? 5 : 0);
      knightOpts.scaleX = 1.24; knightOpts.scaleY = 0.78;
      ctx.fillStyle = "rgba(255,254,248,0.88)";
      ctx.fillRect(heroX - 10 - t * 24, 204, 8, 5); ctx.fillRect(heroX + 28 + t * 24, 204, 8, 5);
    } else if (type === "dash") {
      heroX = 118 + Math.sin(t * Math.PI) * 86;
      ctx.globalAlpha = 0.28; drawHiBitKnight(ctx, heroX - 24, heroY, {});
      ctx.globalAlpha = 0.14; drawHiBitKnight(ctx, heroX - 44, heroY, {});
      ctx.globalAlpha = 1;
    } else if (type === "magic") {
      const mx = heroX + 30 + t * 172;
      ctx.fillStyle = "rgba(142, 120, 184, 0.35)"; ctx.fillRect(mx - 4, heroY + 8, 24, 24);
      ctx.fillStyle = "#8E78B8"; ctx.fillRect(mx, heroY + 12, 16, 16);
      ctx.fillStyle = "#F3EDFF"; ctx.fillRect(mx + 4, heroY + 16, 8, 8);
      enemyHit = t > 0.74;
    } else if (type === "laser") {
      enemyHit = t > 0.2 && t < 0.88;
      const beamAlpha = Math.min(1, t * 6) * Math.min(1, (1 - t) * 8);
      for (let i = 0; i < 7; i++) {
        const sx = heroX + 16 + (i % 3) * 4;
        const sy = heroY + 2 + i * 4.4;
        const ex = enemyX + 6 + (i % 2) * 7;
        const ey = enemyY - 2 + i * 4.4;
        ctx.globalAlpha = Math.max(0, beamAlpha * (0.62 + 0.38 * Math.abs(Math.sin(t * 12 + i))));
        drawPixelBeam(ctx, sx, sy, ex, ey, i % 2 ? "#F2D36B" : "#FFE58F");
      }
      ctx.globalAlpha = 1;
      if (t > 0.18) {
        ctx.fillStyle = "#FFE58F";
        for (let i = 0; i < 6; i++) {
          const a = i * 1.25 + t * 5;
          ctx.fillRect(enemyX + 10 + Math.cos(a) * 10, enemyY + 8 + Math.sin(a) * 8, 3, 3);
        }
      }
    } else if (type === "heal") {
      ctx.fillStyle = "rgba(92, 229, 165, 0.22)";
      ctx.fillRect(heroX - 2, heroY - 26, 32, 68);
      ctx.fillStyle = "#5CE5A5";
      ctx.fillRect(heroX + 12, heroY - 12 - t * 24, 4, 12);
      ctx.fillRect(heroX + 8, heroY - 8 - t * 24, 12, 4);
    } else if (type === "slime_drop") {
      const fall = Math.min(1, t / 0.62);
      const eased = fall * fall;
      const targetY = heroY - 30;
      const squash = Math.max(0, (t - 0.62) / 0.38);
      giantSlime = {
        x: heroX - 32,
        y: -100 + eased * (targetY + 100),
        sx: 3.5 + squash * 1.1,
        sy: Math.max(0.55, 3.5 - squash * 1.0),
        alpha: Math.max(0, 1 - squash * 0.9)
      };
      if (t < 0.62) {
        const shadow = Math.min(1, t / 0.62);
        ctx.fillStyle = `rgba(28, 42, 35, ${(0.12 + shadow * 0.22).toFixed(2)})`;
        ctx.fillRect(heroX - 24 + shadow * 12, 206, 64 - shadow * 24, 4);
      }
      knightOpts.hurt = t > 0.62;
      if (t > 0.62) {
        ctx.fillStyle = "rgba(255,254,248,0.8)";
        ctx.fillRect(heroX - 16, 204, 10, 4);
        ctx.fillRect(heroX + 24, 204, 10, 4);
        ctx.fillStyle = "#FFE58F";
        ctx.fillRect(heroX - 6, 196, 4, 4);
        ctx.fillRect(heroX + 30, 198, 4, 4);
      }
    } else if (type === "coin") {
      const cy = heroY - 14 - Math.sin(t * Math.PI) * 34;
      const cw = Math.max(4, Math.abs(Math.cos(t * Math.PI * 3)) * 12);
      ctx.fillStyle = "#1E2A24"; ctx.fillRect(heroX + 13 - cw / 2 - 1, cy - 1, cw + 2, 16);
      ctx.fillStyle = "#E6B93D"; ctx.fillRect(heroX + 13 - cw / 2, cy, cw, 14);
      ctx.fillStyle = "#FFF7D6"; ctx.fillRect(heroX + 13 - cw / 4, cy + 3, cw / 2, 8);
    } else if (type === "hurt") {
      const lunge = Math.sin(t * Math.PI);
      enemyX = 304 - lunge * 136;
      enemyY = 190 - lunge * 12;
      heroX = 118 - lunge * 18;
      knightOpts.hurt = t < 0.65;
      if (t > 0.18 && t < 0.82) {
        ctx.fillStyle = "rgba(255, 254, 248, 0.62)";
        ctx.fillRect(enemyX + 28 + (1 - t) * 18, enemyY + 18, 6, 3);
        ctx.fillRect(enemyX + 28 + (1 - t) * 30, enemyY + 13, 4, 2);
      }
      if (t > 0.42) {
        const flash = Math.max(0, 1 - (t - 0.42) / 0.28);
        ctx.fillStyle = `rgba(255, 229, 143, ${(0.85 * flash).toFixed(2)})`;
        ctx.fillRect(heroX + 24, heroY + 8, 4, 4);
        ctx.fillRect(heroX + 17, heroY - 2, 3, 3);
        ctx.fillRect(heroX + 30, heroY + 2, 3, 3);
      }
    } else if (type === "powerup" || type === "victory") {
      ctx.fillStyle = "rgba(242, 211, 107, 0.38)"; ctx.fillRect(heroX - 4, heroY - 36, 36, 78);
      ctx.fillStyle = "#FFF4B8";
      ctx.fillRect(heroX + 2, heroY - 10 - t*26, 3, 3);
      ctx.fillRect(heroX + 24, heroY - 4 - t*30, 3, 3);
    } else if (type === "footstep") {
      heroY = 168 + (Math.sin(t * Math.PI * 6) > 0 ? 0 : 2);
      if (Math.abs(Math.sin(t * Math.PI * 6)) > 0.7) {
        ctx.fillStyle = "rgba(255, 254, 248, 0.65)";
        ctx.fillRect(heroX - 4, 206, 5, 3);
        ctx.fillRect(heroX + 22, 206, 5, 3);
      }
    } else if (type === "death") {
      heroX = 118;
      heroY = 168 + Math.min(24, t * 28);
      knightOpts.hurt = t < 0.28;
      knightOpts.scaleY = Math.max(0.32, 1 - t * 0.6);
      knightOpts.scaleX = 1 + t * 0.3;
      ctx.globalAlpha = Math.max(0.15, 1 - t * 0.7);
    } else if (type === "kill") {
      enemyHit = t > 0.05 && t < 0.55;
      enemyX = 304 + Math.sin(t * Math.PI) * 10;
      if (t > 0.15) {
        const r = (t - 0.15) * 48;
        ctx.fillStyle = "#E6B93D";
        ctx.fillRect(enemyX - r, enemyY - 8 - r / 2, 4, 4);
        ctx.fillRect(enemyX + 20 + r, enemyY - 14 - r / 2, 4, 4);
        ctx.fillRect(enemyX + 8 - r / 2, enemyY - 22 - r, 4, 4);
      }
    } else if (type === "ui") {
      const pulse = Math.sin(t * Math.PI);
      ctx.fillStyle = "rgba(75, 139, 111, " + (0.22 + 0.48 * pulse).toFixed(3) + ")";
      ctx.fillRect(204, 52, 56, 32);
      ctx.strokeStyle = "#1E2A24"; ctx.lineWidth = 2;
      ctx.strokeRect(204, 52, 56, 32);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(216, 67, 32, 3);
    }

    if (state.anim.floatText) {
      const fColor = (type === "heal" || type === "powerup" || type === "victory" || type === "ui") ? "#67E8A5" : "#FF8A7A";
      const heroSideText = type === "hurt" || type === "death" || type === "heal" || type === "powerup" || type === "victory" || type === "ui" || type === "slime_drop";
      drawPixelFloatText(
        ctx,
        state.anim.floatText,
        (heroSideText ? heroX : enemyX) + 2,
        (heroSideText ? heroY - 20 : enemyY - 14) - t * 22,
        fColor
      );
    }
  }

  drawHiBitKnight(ctx, heroX, heroY, knightOpts);
  const slimeGone = state.anim.active && (
    (state.anim.type === "kill" && state.anim.t > 0.62) ||
    state.anim.type === "slime_drop"
  );
  if (!slimeGone) drawHiBitSlime(ctx, enemyX, enemyY, now / 280, enemyHit);
  if (giantSlime) {
    ctx.save();
    ctx.globalAlpha = giantSlime.alpha;
    ctx.translate(giantSlime.x, giantSlime.y);
    ctx.scale(giantSlime.sx, giantSlime.sy);
    drawHiBitSlime(ctx, 0, 0, now / 180, false);
    ctx.restore();
  }

  // 9. 漂浮森林微光孢子粒子
  ctx.fillStyle = "rgba(255, 252, 224, 0.8)";
  for (let i = 0; i < 7; i++) {
    const px = ((now * 0.016 + i * 74) % 464);
    const py = 192 - Math.abs(Math.sin(now / 850 + i * 1.3)) * 56;
    ctx.fillRect(Math.floor(px), Math.floor(py), 2, 2);
  }

  ctx.restore();
  requestAnimationFrame(renderStage);
}

/* ==========================================================================
   7. 音频渲染 vs 纯重听分离
   ========================================================================== */
const MP_COST_MAGIC = 25;
const MP_COST_HEAL = 15;
const MP_REGEN_PER_SEC = 5;
let enemyRespawnTimer = null;

function scheduleEnemyRespawn() {
  clearTimeout(enemyRespawnTimer);
  enemyRespawnTimer = setTimeout(() => {
    state.anim.enemyHp = state.enemyHpMax;
    state.enemyMp = state.enemyMpMax;
    updateHudBars();
  }, 700);
}

function setHudBar(barId, textId, value, max) {
  const bar = document.getElementById(barId);
  const text = document.getElementById(textId);
  if (!bar || !text) return;
  const ratio = Math.max(0, Math.min(1, value / Math.max(1, max)));
  bar.style.width = `${(ratio * 100).toFixed(1)}%`;
  bar.classList.toggle("is-low", ratio < 0.25);
  text.textContent = `${Math.round(value)}`;
}

function updateHudBars() {
  setHudBar("hudPlayerHpBar", "hudPlayerHpText", state.playerHp, state.playerHpMax);
  setHudBar("hudPlayerMpBar", "hudPlayerMpText", state.mp, state.mpMax);
  setHudBar("hudEnemyHpBar", "hudEnemyHpText", state.anim.enemyHp, state.enemyHpMax);
  setHudBar("hudEnemyMpBar", "hudEnemyMpText", state.enemyMp, state.enemyMpMax);
}

function spendMp(amount) {
  state.mp = Math.max(0, Math.min(state.mpMax, state.mp - amount));
  state.mpRegenPauseUntil = Date.now() + 1200;
  updateHudBars();
}

function spendEnemyMp(amount) {
  state.enemyMp = Math.max(0, Math.min(state.enemyMpMax, state.enemyMp - amount));
  state.enemyMpRegenPauseUntil = Date.now() + 1000;
  updateHudBars();
}

function triggerStageAnim(overrideAnimType = null, options = {}) {
  const animType = overrideAnimType || state.selectedEventId;
  state.anim.active = true; state.anim.type = animType; state.anim.t = 0;

  clearTimeout(enemyRespawnTimer);
  enemyRespawnTimer = null;
  if (state.anim.enemyHp <= 0 && animType !== "kill") {
    state.anim.enemyHp = state.enemyHpMax;
    state.enemyMp = state.enemyMpMax;
  }

  if (options.spendMp !== false) {
    if (animType === "magic") spendMp(MP_COST_MAGIC);
    else if (animType === "heal") spendMp(MP_COST_HEAL);
  }

  if (["attack", "heavy", "shoot", "magic", "laser"].includes(animType)) {
    const dmg = animType === "heavy" ? 36 : (animType === "laser" ? 24 : 16);
    state.anim.floatText = `-${dmg}`;
    state.anim.enemyHp = state.anim.enemyHp <= dmg ? state.enemyHpMax : state.anim.enemyHp - dmg;
  } else if (animType === "heal") {
    const beforeHeal = state.playerHp;
    state.playerHp = Math.min(state.playerHpMax, state.playerHp + 25);
    const healed = Math.round(state.playerHp - beforeHeal);
    state.anim.floatText = healed > 0 ? `+${healed} HP` : "HP FULL";
  } else if (animType === "powerup") state.anim.floatText = "LEVEL UP!";
  else if (animType === "victory") state.anim.floatText = "VICTORY!";
  else if (animType === "hurt") {
    state.anim.floatText = "-12";
    state.playerHp = Math.max(0, state.playerHp - 12);
    spendEnemyMp(10);
  } else if (animType === "slime_drop") {
    state.anim.floatText = "-25";
    state.playerHp = Math.max(0, state.playerHp - 25);
    spendEnemyMp(15);
  } else if (animType === "death") {
    state.anim.floatText = "K.O.";
    state.playerHp = 0;
  } else if (animType === "kill") {
    state.anim.floatText = "击杀 +1";
    state.anim.enemyHp = 0;
    state.enemyMp = 0;
    scheduleEnemyRespawn();
  } else if (animType === "ui") state.anim.floatText = "OK";
  else state.anim.floatText = "";

  updateHudBars();

  const start = performance.now();
  function step(now) {
    state.anim.t = Math.min(1, (now - start) / 420);
    if (state.anim.t < 1) requestAnimationFrame(step);
    else { state.anim.active = false; state.anim.floatText = ""; }
  }
  requestAnimationFrame(step);
}

function updateTelemetryUI() {
  if (!state.currentAudio) return;
  const { sampleCount, clipped, duration, peakDb } = state.currentAudio;
  const { rate, bit } = state.exportSpec;
  const outSamples = Math.floor(sampleCount / (BASE_RATE / rate));
  const kb = ((44 + outSamples * (bit / 8)) / 1024).toFixed(1);

  document.getElementById("telSize").textContent = `${kb}kB`;
  document.getElementById("telSamples").textContent = outSamples;
  const clipEl = document.getElementById("telClipped");
  clipEl.textContent = clipped;
  clipEl.classList.toggle("telemetry-warn", clipped > 0);
  clipEl.title = clipped > 0 ? `${clipped} 处削波，建议降低颗粒或时长` : "无削波";
  document.getElementById("scopeMetaText").textContent =
    `${duration.toFixed(2)}s · ${rate/1000}kHz ${bit}-bit`;
  document.getElementById("scopeSeedText").textContent = state.jingleId
    ? `JINGLE · ${state.jingleLabel}`
    : `Seed #${state.seed}`;
  document.getElementById("agentStep3").textContent = `质检 Agent：峰值 ${peakDb}dBFS · Clipped: ${clipped} · ${kb}kB`;
}

function synthesizeAndPlay(customLog = null, overrideAnimType = null, options = {}) {
  const hadJingle = Boolean(state.jingleId);
  clearJingleState();
  if (hadJingle && !state.seed) state.seed = Math.floor(1000 + Math.random() * 8999);
  const { ev } = findEvent(state.selectedEventId);
  state.currentAudio = synthesizeJSFXR(state.baseParams, state.mod, state.seed);
  computeCachedWaveformBars(state.currentAudio.samples);
  updateTelemetryUI();

  if (customLog) {
    document.getElementById("agentStep1").textContent = customLog.step1;
    document.getElementById("agentStep2").textContent = customLog.step2;
  } else {
    document.getElementById("agentStep1").textContent = `策划 Agent：匹配「${ev.label}」(${ev.recipeDesc})`;
    document.getElementById("agentStep2").textContent = `合成 Agent：Seed #${state.seed} 渲染变体 #${state.variantNum}`;
  }

  playCachedPCM(state.currentAudio.samples);
  triggerStageAnim(overrideAnimType, { spendMp: options.spendMp !== false });
  updateStatusPill();
}

function replayCurrentSound() {
  if (!state.currentAudio) return;
  playCachedPCM(state.currentAudio.samples);
  const jingle = state.jingleId ? getJingleById(state.jingleId) : null;
  triggerStageAnim(jingle ? (jingle.anim || "powerup") : null);
}

function rollNewSoundForEvent(eventId, isSameClick, options = {}) {
  cancelPendingTune();
  const { ev } = findEvent(eventId);
  const bound = state.boundMap[eventId];
  state.selectedEventId = eventId;

  // 已保存的动作一律回放那条，不再随机；想换新声音走「换一条」或按 R。
  if (bound && !options.forceNew && bound.jingleId) {
    restoreJingle(bound, ev, options.play !== false);
    return;
  }
  clearJingleState();

  if (bound && !options.forceNew) {
    state.baseParams = { ...bound.baseParams };
    state.mod = { ...bound.mod };
    state.seed = bound.seed;
    state.variantNum = 1;
  } else {
    state.variantNum = isSameClick ? state.variantNum + 1 : 1;
    state.seed = Math.floor(1000 + Math.random() * 8999);
    state.baseParams = ev.genParams();
    state.mod = { pitch: 1.0, grit: 60, len: 1.0 };
  }

  document.getElementById("currentEventTitle").textContent = ev.label;
  document.getElementById("aiParseBanner").textContent = bound && !options.forceNew
    ? `✦ 已回放「${ev.label}」保存的那条：${ev.recipeDesc}`
    : `✦ 当前动作配方：${ev.recipeDesc}（换一条或按 R 出新变体）`;
  renderVibeChips(ev.vibes);
  syncSliders(); updateStatusPill(); renderEventTree();
  if (options.play !== false) synthesizeAndPlay();
}

/* ==========================================================================
   8. AI 导演语义解析器
   ========================================================================== */
const DEFAULT_VIBES = ["重剑破甲", "清脆明亮", "纯正 8-Bit 复古", "短促利落"];

function renderVibeChips(list) {
  const box = document.getElementById("vibeChips");
  if (!box) return;
  const words = (Array.isArray(list) ? list : DEFAULT_VIBES)
    .map(word => String(word == null ? "" : word).trim())
    .filter(Boolean)
    .slice(0, 4);
  const finalWords = words.length ? words : DEFAULT_VIBES;
  box.innerHTML = "";
  finalWords.forEach(word => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vibe-chip";
    btn.dataset.vibe = word;
    btn.textContent = word;
    btn.onclick = () => applyLocalTagIntent(word);
    box.appendChild(btn);
  });
}

function cancelPendingTune() {
  tuneSeq += 1;
  if (tuneAbort) {
    tuneAbort.abort();
    tuneAbort = null;
  }
}

function hashText(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function applyLocalTagIntent(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;
  cancelPendingTune();
  const seed = 1000 + (hashText(`${state.selectedEventId}:${text}`) % 8999);
  applyAiIntentLocal(text, { deterministic: true, seed });
  flashAiBanner(`✦ 本地预设「${text}」已应用，听感固定可复现`);
}

function flashAiBanner(text) {
  const banner = document.getElementById("aiParseBanner");
  banner.textContent = text;
  banner.classList.remove("flash");
  void banner.offsetWidth;
  banner.classList.add("flash");
  setTimeout(() => banner.classList.remove("flash"), 380);
}

const TUNE_CACHE_KEY = "gameso_tune_cache_v3";
const TUNE_CACHE_LIMIT = 80;
const tuneCache = new Map();
let tuneAbort = null;
let tuneSeq = 0;

function loadTuneCache() {
  try {
    const raw = localStorage.getItem(TUNE_CACHE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return;
    Object.entries(data).forEach(([key, value]) => {
      if (value && typeof value === "object") tuneCache.set(key, value);
    });
  } catch (err) {}
}

function saveTuneCache() {
  try {
    const entries = [...tuneCache.entries()].slice(-TUNE_CACHE_LIMIT);
    localStorage.setItem(TUNE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (err) {}
}

function tuneKey(text) {
  return `${state.selectedEventId}|${text}`;
}

function isValidTune(data) {
  return Boolean(data)
    && typeof data.pitch === "number"
    && typeof data.grit === "number"
    && typeof data.length === "number";
}

function tunePayload(text) {
  return JSON.stringify({
    text,
    current: { pitch: state.mod.pitch, grit: state.mod.grit, length: state.mod.len },
    current_action: state.selectedEventId,
    actions: EVENT_GROUPS.flatMap(group => group.events.map(ev => ({ id: ev.id, label: ev.label })))
  });
}

async function fetchTune(text) {
  if (!PAY_API_BASE) return null;
  if (tuneAbort) tuneAbort.abort();
  const ctrl = new AbortController();
  tuneAbort = ctrl;
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`${PAY_API_BASE}/api/tune`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: tunePayload(text),
      signal: ctrl.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    return isValidTune(data) ? data : null;
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
    if (tuneAbort === ctrl) tuneAbort = null;
  }
}

function cacheTune(text, remote) {
  if (!isValidTune(remote)) return;
  tuneCache.set(tuneKey(text), remote);
  saveTuneCache();
}

/* 路演固定曲目：命中后只走本地配方，不再请求模型精调，保证现场听感稳定。 */
const FIXED_DEMO_PROMPTS = new Set(["赛博激光", "巨大史莱姆"]);

const ACTION_KEYWORDS = [
  ["coin", ["金币", "硬币", "钱币", "拾取", "叮当", "银币", "掉钱"]],
  ["kill", ["击杀", "击败", "秒杀", "怪物死", "敌人消失", "消灭"]],
  ["death", ["阵亡", "死亡", "倒下", "团灭", "倒地", "去世"]],
  ["footstep", ["脚步", "跑步", "奔跑", "走路", "足音"]],
  ["ui", ["按钮", "确认音", "界面音", "菜单音", "点击音", "提示音"]],
  ["heal", ["治疗", "回血", "加血", "补血", "圣光", "复活", "重生", "复苏", "恢复", "回春", "痊愈", "满血"]],
  ["powerup", ["升级", "开箱", "强化", "变身", "进阶"]],
  ["jump", ["跳跃", "跳起", "二段跳", "起跳"]],
  ["land", ["落地", "着地", "着陆"]],
  ["dash", ["冲刺", "闪避", "翻滚", "突进"]],
  ["hurt", ["受伤", "受击", "被砍", "挨打", "掉血", "被打"]],
  ["magic", ["魔法", "奥术", "施法", "法术", "咒术", "元素"]],
  ["block", ["格挡", "盾", "弹反", "招架", "挡住", "防御"]],
  ["shoot", ["射击", "射箭", "箭矢", "远程", "子弹", "开枪"]],
  ["heavy", ["重击", "爆炸", "重剑", "破甲", "轰", "爆裂", "碎裂"]],
  ["attack", ["攻击", "挥砍", "刀锋", "斩击", "劈砍"]]
];

function detectLocalAction(text) {
  // 取命中最长的那个关键词，而不是按表顺序先命中先返回。
  // 这样「治疗攻击」会归到治疗，「金币拾取」不会被「拾取」以外的短词抢走。
  const lower = String(text || "").toLowerCase();
  let hitId = null;
  let hitLen = 0;
  for (const [id, words] of ACTION_KEYWORDS) {
    for (const word of words) {
      const key = String(word).toLowerCase();
      if (key && lower.includes(key) && key.length > hitLen) {
        hitId = id;
        hitLen = key.length;
      }
    }
  }
  return hitId;
}

function switchActionForTuning(targetId) {
  if (!targetId || targetId === state.selectedEventId) return false;
  rollNewSoundForEvent(targetId, false, { play: false });
  return true;
}

const PHYSICAL_ACTIONS = new Set(["attack", "heavy", "block", "shoot"]);

function acceptRemoteAction(action) {
  if (!action) return action;
  // 物理打击类不接受模型把动作改成金币拾取，避免金属声被换成叮铃金币声
  if (PHYSICAL_ACTIONS.has(state.selectedEventId) && action === "coin") return null;
  return action;
}

function applyRemoteTune(text, remote) {
  document.getElementById("aiPromptInput").value = text;
  syncAiClear();
  const localAction = detectLocalAction(text);
  const requestedAction = remote.action;
  // 只有输入明确命中该动作的关键词，或模型只是返回当前动作时，才允许切换。
  // 这样模型把「普通攻击」误判成 UI、或把金属声判成金币时，都不会把当前动作切走。
  const actionAllowed = Boolean(requestedAction)
    && (requestedAction === state.selectedEventId || requestedAction === localAction);
  const acceptedAction = actionAllowed ? acceptRemoteAction(requestedAction) : null;
  const blockedSwitch = Boolean(requestedAction) && !acceptedAction;
  const physicalCoinBlocked = blockedSwitch && requestedAction === "coin" && PHYSICAL_ACTIONS.has(state.selectedEventId);
  const switched = switchActionForTuning(acceptedAction);
  state.mod = { pitch: remote.pitch, grit: remote.grit, len: remote.length };
  syncSliders();
  updateStatusPill();
  if (!blockedSwitch && Array.isArray(remote.suggestions) && remote.suggestions.filter(Boolean).length) {
    renderVibeChips(remote.suggestions);
  }
  const targetLabel = findEvent(state.selectedEventId).ev.label;
  flashAiBanner(physicalCoinBlocked
    ? `✦ 已保留「${targetLabel}」的金属底子，只精调参数，不换动作`
    : blockedSwitch
      ? `✦ 已保留当前动作「${targetLabel}」，只精调参数，不换动作`
      : switched
        ? `✦ 已切到「${targetLabel}」并精调：${remote.reply || "三个滑块已按描述调整"}`
        : `✦ AI 精调「${text}」：${remote.reply || "三个滑块已按描述调整"}`);
  synthesizeAndPlay({
    step1: `策划 Agent：语义拆解「${text}」→ 声学特征矩阵`,
    step2: `合成 Agent：Pitch ${remote.pitch}x / Grit ${remote.grit}% / Len ${remote.length}x`
  }, null, { spendMp: false });
}

async function applyAiIntent(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;
  pushPromptHistory(text);
  cancelPendingTune();

  const jingle = detectJingle(text);
  if (jingle) {
    playJingle(jingle, text);
    return;
  }

  const cached = tuneCache.get(tuneKey(text));
  if (cached) {
    applyRemoteTune(text, cached);
    return;
  }

  const localTarget = detectLocalAction(text);
  const switchedNow = switchActionForTuning(localTarget);
  if (switchedNow) {
    flashAiBanner(`✦ 已按描述切到「${findEvent(state.selectedEventId).ev.label}」，正在调音`);
  }
  applyAiIntentLocal(text);

  const demoKey = text.replace(/[，。！？!?、\s]/g, "");
  if (FIXED_DEMO_PROMPTS.has(demoKey)) {
    flashAiBanner(`✦ 演示固定曲目「${text}」：本地配方已锁定，现场听感稳定`);
    return;
  }

  const seqAt = ++tuneSeq;
  flashAiBanner(`✦ 已按本地规则调好「${text}」，AI 正在精调…`);

  const remote = await fetchTune(text);
  if (!remote || seqAt !== tuneSeq) return;
  cacheTune(text, remote);
  applyRemoteTune(text, remote);
}

function applyAiIntentLocal(rawText, options = {}) {
  const text = rawText.trim();
  if (!text) return;
  document.getElementById("aiPromptInput").value = text;
  syncAiClear();
  clearJingleState();

  const deterministic = Boolean(options.deterministic);
  const seedBase = Number.isFinite(options.seed) ? options.seed : 1;
  const localRandom = deterministic ? createSeededRandom(seedBase) : Math.random;

  // 快捷标签用固定种子重生成基础配方，保证同一点击每次都是同一条声音
  if (deterministic) {
    const { ev } = findEvent(state.selectedEventId);
    const previousRandom = activeRandom;
    activeRandom = createSeededRandom(seedBase);
    state.baseParams = ev.genParams();
    activeRandom = previousRandom;
  }

  const t = text.toLowerCase();
  let parseSummary = "";
  let paramDetail = "";
  let animOverride = null;

  if (t.includes("重剑") || t.includes("破甲")) {
    state.baseParams = {
      wave: 3, baseFreq: 0.16, minFreq: 0.02,
      slide: -0.42, deltaSlide: -0.12,
      attack: 0, sustain: 0.16, punch: 0.88, decay: 0.36,
      duty: 0.35, dutySweep: -0.15,
      arpMod: 0.22, arpSpeed: 0.78,
      vibDepth: 0.12, vibSpeed: 0.4,
      lpFilter: 0.72, hpFilter: 0.14,
      phaser: 0.28, phaserSweep: -0.18, repeat: 0
    };
    state.mod = { pitch: 0.65, grit: 95, len: 1.30 };
    parseSummary = `✦ 已解析「${text}」：低频重劈冲击 + 金属破甲瞬态碎裂`;
    paramDetail = axisSummary("相位器");
    animOverride = "heavy";
  } else if (t.includes("赛博") || t.includes("激光") || t.includes("电子")) {
    state.baseParams = {
      wave: 1, baseFreq: 0.74, minFreq: 0.18,
      slide: 0.14, deltaSlide: 0.05,
      attack: 0, sustain: 0.18, punch: 0.48, decay: 0.35,
      duty: 0.35, dutySweep: 0.12,
      arpMod: 0.58, arpSpeed: 0.88,
      vibDepth: 0.06, vibSpeed: 0.75,
      lpFilter: 1.0, hpFilter: 0.14,
      phaser: 0.36, phaserSweep: 0.22, repeat: 0
    };
    state.mod = { pitch: 1.45, grit: 30, len: 1.10 };
    parseSummary = `✦ 已解析「${text}」：高频锯齿激光 + 快速上扬琶音，电子感拉满`;
    paramDetail = axisSummary("锯齿轮廓 · 快速琶音");
    animOverride = "laser";
  } else if (t.includes("史莱姆") || t.includes("粘液") || t.includes("黏")) {
    state.baseParams = {
      wave: 3, baseFreq: 0.14, minFreq: 0,
      slide: -0.16, deltaSlide: -0.06,
      attack: 0.02, sustain: 0.24, punch: 0.10, decay: 0.45,
      duty: 0.5, dutySweep: 0,
      arpMod: 0, arpSpeed: 0,
      vibDepth: 0.20, vibSpeed: 0.35,
      lpFilter: 0.40, hpFilter: 0.02,
      phaser: -0.20, phaserSweep: 0, repeat: 0.25
    };
    state.mod = { pitch: 0.70, grit: 50, len: 1.30 };
    parseSummary = `✦ 已解析「${text}」：巨型史莱姆高空坠落 + 低频黏稠冲击`;
    paramDetail = axisSummary("相位器");
    animOverride = "slime_drop";
  } else if (t.includes("沉") || t.includes("重") || t.includes("炸")) {
    state.baseParams.lpFilter = 0.50;
    state.baseParams.punch = 0.82;
    state.mod = { pitch: 0.65, grit: 90, len: 1.35 };
    parseSummary = `✦ 已解析「${text}」：压低音高重心 + 加强低通厚重冲击`;
    paramDetail = axisSummary("低通厚重");
    animOverride = "heavy";
  } else if (t.includes("脆") || t.includes("亮") || t.includes("金币")) {
    state.baseParams.wave = 0;
    state.baseParams.hpFilter = 0.24;
    state.baseParams.arpMod = 0.42;
    state.baseParams.arpSpeed = 0.66;
    state.mod = { pitch: 1.35, grit: 25, len: 0.90 };
    parseSummary = `✦ 已解析「${text}」：拉高泛音明度 + 二段清脆上行琶音`;
    paramDetail = axisSummary("高通提亮");
  } else if (t.includes("复古") || t.includes("8-bit") || t.includes("8bit") || t.includes("8")) {
    state.baseParams.wave = 0;
    state.baseParams.duty = 0.25;
    state.baseParams.lpFilter = 1.0;
    state.mod = { pitch: 1.05, grit: 45, len: 0.95 };
    parseSummary = `✦ 已解析「${text}」：切换纯正 25% 占空比 NES 复古方波`;
    paramDetail = axisSummary("25% 占空比方波");
  } else if (t.includes("短") || t.includes("利落") || t.includes("快")) {
    state.mod.len = 0.55;
    state.baseParams.decay = Math.min(state.baseParams.decay, 0.14);
    parseSummary = `✦ 已解析「${text}」：大幅收紧尾音衰减，保留瞬态爆发`;
    paramDetail = axisSummary("瞬态裁剪");
  } else {
    state.baseParams.phaser = 0.22;
    state.mod.pitch = +(0.85 + localRandom() * 0.4).toFixed(2);
    state.mod.grit = Math.round(40 + localRandom() * 45);
    parseSummary = `✦ 已解析「${text}」：AI 语义映射到当前动作声学变体`;
    paramDetail = axisSummary();
  }

  state.seed = deterministic ? seedBase : Math.floor(1000 + Math.random() * 8999);
  state.variantNum += 1;
  syncSliders();
  updateStatusPill();
  flashAiBanner(parseSummary);

  synthesizeAndPlay({
    step1: `策划 Agent：语义拆解「${text}」→ 声学特征矩阵`,
    step2: `合成 Agent：重构参数 (${paramDetail})`
  }, animOverride, { spendMp: false });
}

/* ==========================================================================
   9. UI 渲染与交互事件绑定
   ========================================================================== */
let lastBoundFlashId = null;
let counterInitialized = false;

function updateSelectionCounter() {
  const counter = document.getElementById("selectionCounter");
  const btn = document.getElementById("batchAgentBtn");
  const total = EVENT_GROUPS.reduce((sum, group) => sum + (group.events ? group.events.length : 0), 0);
  const selected = EVENT_GROUPS.reduce((sum, group) => {
    return sum + (group.events || []).filter(ev => Boolean(state.boundMap[ev.id])).length;
  }, 0);
  const complete = total > 0 && selected === total;

  if (counter) {
    const prev = counter.dataset.count;
    counter.textContent = complete ? `已选 ${selected}/${total} ✓` : `已选 ${selected}/${total}`;
    counter.dataset.count = String(selected);
    counter.title = `已选 ${selected} / ${total}`;
    counter.classList.toggle("is-complete", complete);
    if (prev !== undefined && prev !== String(selected)) {
      counter.classList.remove("pop");
      void counter.offsetWidth;
      counter.classList.add("pop");
    }
    if (counterInitialized && complete && prev !== String(selected) && lastBoundFlashId !== "__all__") {
      showToast(`整套 ${total} 条动作已集齐，可以导出音效包了`);
    }
  }
  counterInitialized = true;
  if (btn) {
    btn.textContent = `✨ 一键选用全部 ${total} 个`;
    btn.setAttribute("aria-label", `一键选用全部 ${total} 个动作，当前已选 ${selected} 个`);
  }
}

function renderGameTypeTabs() {
  const tabs = document.getElementById("gameTypeTabs");
  if (!tabs) return;
  tabs.innerHTML = "";
  GAME_TYPES.forEach(type => {
    const isActive = Boolean(activeGameType) && type.id === activeGameType.id;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `game-type-tab${isActive ? " is-active" : ""}${type.ready ? "" : " is-soon"}`;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(isActive));
    if (!type.ready) btn.setAttribute("aria-label", `${type.label}（敬请期待）`);

    const label = document.createElement("span");
    label.textContent = type.label;
    btn.appendChild(label);
    if (!type.ready) {
      const badge = document.createElement("span");
      badge.className = "tab-soon";
      badge.textContent = type.badge || "敬请期待";
      btn.appendChild(badge);
    }
    btn.onclick = () => selectGameType(type.id);
    tabs.appendChild(btn);
  });

  const libraryTitle = document.getElementById("libraryTitle");
  if (libraryTitle && activeGameType) libraryTitle.textContent = activeGameType.libraryTitle || "游戏动作库";
  updateSelectionCounter();
}

function selectGameType(typeId) {
  const type = GAME_TYPES.find(t => t.id === typeId);
  if (!type) return;

  if (!type.ready) {
    showToast(type.comingSoonTip || "正在调优中，欢迎在反馈区许愿");
    const feedbackBtn = document.getElementById("feedbackBtn");
    if (feedbackBtn) {
      feedbackBtn.classList.add("attention");
      setTimeout(() => feedbackBtn.classList.remove("attention"), 1400);
    }
    return;
  }

  if (activeGameType && type.id === activeGameType.id) return;
  cancelPendingTune();
  const nextGroups = Array.isArray(type.groups) ? type.groups : [];
  const first = nextGroups[0] && nextGroups[0].events[0];
  if (!first) {
    showToast("这个品类的音效还在整理中");
    return;
  }
  activeGameType = type;
  EVENT_GROUPS = nextGroups;
  clearJingleState();

  state.selectedEventId = first.id;
  state.variantNum = 1;
  state.seed = Math.floor(1000 + Math.random() * 8999);
  state.mod = { pitch: 1.0, grit: 60, len: 1.0 };
  state.baseParams = first.genParams();
  clearTimeout(enemyRespawnTimer);
  enemyRespawnTimer = null;
  state.anim = { active: false, type: first.id, t: 0, enemyHp: state.enemyHpMax, floatText: "" };
  state.enemyMp = state.enemyMpMax;

  renderGameTypeTabs();
  renderEventTree();
  document.getElementById("currentEventTitle").textContent = first.label;
  document.getElementById("aiParseBanner").textContent = `✦ 已切到「${first.label}」，点左侧动作即可试听新品类`;
  renderVibeChips(first.vibes || DEFAULT_VIBES);
  syncSliders();
  updateStatusPill();
  updateExportButtonLabel();
  synthesizeAndPlay(null, null, { spendMp: false });
}

function renderEventTree() {
  const box = document.getElementById("eventTree");
  const flashId = lastBoundFlashId;
  lastBoundFlashId = null;
  box.innerHTML = "";
  EVENT_GROUPS.forEach(group => {
    const block = document.createElement("div");
    block.innerHTML = `<div class="cat-label"><span class="cat-dot" style="background:${group.color};"></span>${group.label}</div>`;
    const grid = document.createElement("div");
    grid.className = "event-grid";
    group.events.forEach(ev => {
      const el = document.createElement("div");
      const active = ev.id === state.selectedEventId;
      const bound = Boolean(state.boundMap[ev.id]);
      const justBound = bound && (flashId === ev.id || flashId === "__all__");
      el.className = `event-item ${active ? "is-active" : ""} ${bound ? "is-bound" : ""} ${justBound ? "just-bound" : ""}`;
      el.innerHTML = `<span class="ev-label">${ev.label}</span>
        <span class="ev-tail">${bound ? '<button type="button" class="event-unbind" title="已选用，点此取消" aria-label="已选用，点此取消"><span class="unbind-check" aria-hidden="true">✓</span><span class="unbind-cross" aria-hidden="true">×</span></button>' : ''}</span>`;
      el.onclick = () => rollNewSoundForEvent(ev.id, active);
      const unbindBtn = el.querySelector(".event-unbind");
      if (unbindBtn) {
        unbindBtn.onclick = e => { e.stopPropagation(); unbindEvent(ev.id); };
      }
      grid.appendChild(el);
    });
    block.appendChild(grid);
    box.appendChild(block);
  });
}

function updateExportButtonLabel() {
  const n = Object.keys(state.boundMap).length;
  document.getElementById("openExportBtn").textContent = n > 0 ? `导出音效包 (${n})` : `导出音效包`;
  const footer = document.querySelector(".left-footer-tip");
  if (footer) footer.classList.toggle("has-bound", n > 0);
  updateSelectionCounter();
}

function unbindEvent(eventId) {
  if (!state.boundMap[eventId]) return;
  const { ev } = findEvent(eventId);
  delete state.boundMap[eventId];
  saveBoundMap();
  updateExportButtonLabel(); updateStatusPill(); renderEventTree();
  flashAiBanner(`✦ 已取消选用「${ev.label}」，可重新挑选`);
}

function clearAllBound() {
  const count = Object.keys(state.boundMap).length;
  if (!count) return;
  state.boundMap = {};
  saveBoundMap();
  updateExportButtonLabel(); updateStatusPill(); renderEventTree();
  flashAiBanner(`✦ 已清空全部 ${count} 条选用`);
}

function updateStatusPill() {
  const bound = state.boundMap[state.selectedEventId];
  const matchesSaved = Boolean(bound) && (state.jingleId
    ? bound.jingleId === state.jingleId
    : !bound.jingleId && bound.seed === state.seed);
  const pill = document.getElementById("bindStatusBadge");
  pill.className = `status-pill ${matchesSaved ? "bound" : "draft"}`;
  pill.textContent = matchesSaved ? "已选用" : (state.jingleId ? "游戏彩蛋" : `试听变体 #${state.variantNum}`);

  const bindBtn = document.getElementById("bindEventBtn");
  if (bindBtn) {
    bindBtn.textContent = matchesSaved ? "✓ 已保存当前音效" : "✓ 选用当前音效";
    bindBtn.classList.toggle("is-bound", matchesSaved);
  }
  const bindHintText = document.getElementById("bindHintText");
  if (bindHintText) {
    bindHintText.textContent = matchesSaved
      ? "已保存，导出时一并打包，再点这个动作会原样回放"
      : "保存当前音效，导出时一并打包，之后点这个动作会原样回放";
  }

  const unbindBtn = document.getElementById("unbindEventBtn");
  if (unbindBtn) unbindBtn.hidden = !bound;
}

/* 三个滑块显示的是这条声音的实际特征，不是相对配方的倍率。
   ------------------------------------------------------------------
   配方本身（baseFreq、punch、滤波、sustain 与 decay）决定滑块落点，
   所以换个动作滑块就该跟着走。拖动滑块时按同一条公式反推回调制值，
   声音仍旧由 baseParams 加 mod 合成，音色逻辑一行都没改。
   基准值取 16 条动作的中位区间，让多数动作落在 1.00x 附近。 */
const AXIS_REF_FREQ = 0.35;
const AXIS_REF_DUR = 0.30;
const AXIS_PITCH_MIN = 0.17, AXIS_PITCH_MAX = 2.71;
const AXIS_LEN_MIN = 0.25, AXIS_LEN_MAX = 3.50;
// 调制值不对外显示，范围放宽到足以让每个动作都能拖满整条轨道，
// 否则软动作的音高、安静动作的颗粒会在半途停住，手感像坏了。
const MOD_PITCH_MIN = 0.05, MOD_PITCH_MAX = 16;
const MOD_GRIT_MIN = -45, MOD_GRIT_MAX = 900;
const MOD_LEN_MIN = 0.10, MOD_LEN_MAX = 12;

function clampNum(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

function axisOf(base, mod) {
  const freq = clampNum(base.baseFreq * mod.pitch, 0.06, 0.95);
  const punch = clampNum(base.punch * (0.5 + mod.grit / 100), 0, 0.95);
  const dur = Math.max(0.01, base.sustain * mod.len) + Math.max(0.06, base.decay * mod.len);
  return {
    pitch: clampNum(freq / AXIS_REF_FREQ, AXIS_PITCH_MIN, AXIS_PITCH_MAX),
    grit: Math.round(clampNum(punch / 0.95 * 100, 0, 100)),
    len: clampNum(dur / AXIS_REF_DUR, AXIS_LEN_MIN, AXIS_LEN_MAX)
  };
}

function modFromAxis(axis, base, current) {
  const pitch = clampNum((axis.pitch * AXIS_REF_FREQ) / Math.max(0.02, base.baseFreq), MOD_PITCH_MIN, MOD_PITCH_MAX);
  const grit = base.punch > 0.01
    ? clampNum(100 * ((axis.grit / 100) * 0.95 / base.punch - 0.5), MOD_GRIT_MIN, MOD_GRIT_MAX)
    : current.grit;
  const baseDur = Math.max(0.01, base.sustain) + Math.max(0.06, base.decay);
  const len = clampNum((axis.len * AXIS_REF_DUR) / baseDur, MOD_LEN_MIN, MOD_LEN_MAX);
  return { pitch, grit, len };
}

function axisSummary(suffix) {
  if (!state.baseParams) return suffix || "";
  const a = axisOf(state.baseParams, state.mod);
  const head = `音高 ${a.pitch.toFixed(2)}x · 颗粒 ${a.grit}% · 时长 ${a.len.toFixed(2)}x`;
  return suffix ? `${head} · ${suffix}` : head;
}

function syncSliders() {
  if (!state.baseParams) return;
  const a = axisOf(state.baseParams, state.mod);
  document.getElementById("sliderPitch").value = a.pitch.toFixed(2);
  document.getElementById("valPitch").textContent = `${a.pitch.toFixed(2)}x`;
  document.getElementById("sliderGrit").value = a.grit;
  document.getElementById("valGrit").textContent = `${a.grit}%`;
  document.getElementById("sliderLen").value = a.len.toFixed(2);
  document.getElementById("valLen").textContent = `${a.len.toFixed(2)}x`;
}

[["Pitch", "pitch"], ["Grit", "grit"], ["Len", "len"]].forEach(([key, field]) => {
  const el = document.getElementById(`slider${key}`);
  el.oninput = () => {
    if (!state.baseParams) return;
    const axis = {
      pitch: Number(document.getElementById("sliderPitch").value),
      grit: Number(document.getElementById("sliderGrit").value),
      len: Number(document.getElementById("sliderLen").value)
    };
    // 只改写被拖动的那一个轴，另外两个保持原值，
    // 否则每次拖动都要经过一轮取整反推，数值会慢慢漂移。
    const next = modFromAxis(axis, state.baseParams, state.mod);
    state.mod = { ...state.mod, [field]: next[field] };
    syncSliders();
  };
  el.onchange = () => synthesizeAndPlay(null, null, { spendMp: false });
});

const aiInputEl = document.getElementById("aiPromptInput");
const aiClearEl = document.getElementById("aiClearBtn");

function syncAiClear() {
  if (aiClearEl) aiClearEl.hidden = !aiInputEl.value;
}

aiInputEl.addEventListener("input", syncAiClear);
if (aiClearEl) {
  aiClearEl.onclick = () => {
    aiInputEl.value = "";
    syncAiClear();
    aiInputEl.focus();
  };
}
syncAiClear();

function handleAiApply() {
  const input = document.getElementById("aiPromptInput");
  const text = input.value.trim();
  if (!text) {
    flashAiBanner("✦ 先输入一句听感，例如「重剑破甲」或「赛博激光」");
    input.focus();
    return;
  }
  applyAiIntent(text);
}


/* 最近用过的调音词。像「火焰魔法」「冰魔法」这种要逐条试的表达，
   调完一次就被清空很难找回来，这里存最近 6 条，点一下就重新应用。 */
const PROMPT_HISTORY_KEY = "gameso_prompt_history_v1";
const PROMPT_HISTORY_MAX = 6;
let promptHistory = [];

function loadPromptHistory() {
  try {
    const raw = localStorage.getItem(PROMPT_HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    promptHistory = Array.isArray(list)
      ? list.filter(item => typeof item === "string" && item.trim()).slice(0, PROMPT_HISTORY_MAX)
      : [];
  } catch (err) {
    promptHistory = [];
  }
}

function savePromptHistory() {
  try { localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(promptHistory)); } catch (err) {}
}

function pushPromptHistory(text) {
  const value = String(text || "").trim();
  if (!value) return;
  promptHistory = [value, ...promptHistory.filter(item => item !== value)].slice(0, PROMPT_HISTORY_MAX);
  savePromptHistory();
  renderPromptHistory();
}

function renderPromptHistory() {
  const box = document.getElementById("promptHistory");
  if (!box) return;
  box.textContent = "";
  if (!promptHistory.length) { box.hidden = true; return; }
  box.hidden = false;
  const label = document.createElement("span");
  label.className = "history-label";
  label.textContent = "最近";
  box.appendChild(label);
  promptHistory.forEach(text => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = text;
    chip.title = `重新应用「${text}」`;
    chip.onclick = () => {
      const input = document.getElementById("aiPromptInput");
      input.value = text;
      syncAiClear();
      handleAiApply();
    };
    box.appendChild(chip);
  });
}

loadPromptHistory();
renderPromptHistory();

document.getElementById("aiApplyBtn").onclick = handleAiApply;
document.getElementById("aiPromptInput").onkeydown = e => {
  if (e.key === "Enter") handleAiApply();
};
renderVibeChips(findEvent(state.selectedEventId).ev.vibes);

document.getElementById("scopeSeedText").onclick = async () => {
  const text = state.jingleId || String(state.seed);
  try {
    await navigator.clipboard.writeText(text);
    flashAiBanner(state.jingleId
      ? `✦ 已复制彩蛋编号 ${text}`
      : `✦ 已复制 Seed #${text}，粘回可复现同一条`);
  } catch (err) {
    flashAiBanner(state.jingleId
      ? `✦ 当前彩蛋：${text}（浏览器未授权剪贴板，请手动记下）`
      : `✦ 当前 Seed #${text}（浏览器未授权剪贴板，请手动记下）`);
  }
};

document.getElementById("rerollActionBtn").onclick = () => rollNewSoundForEvent(state.selectedEventId, true, { forceNew: true });
document.getElementById("stageWrapper").onclick = () => rollNewSoundForEvent(state.selectedEventId, true);
document.getElementById("replaySameBtn").onclick = replayCurrentSound;
document.getElementById("waveformCanvas").onclick = replayCurrentSound;

document.getElementById("downloadSingleWavBtn").onclick = () => {
  if (!state.currentAudio) return;
  const { rate, bit, gainDb } = state.exportSpec;
  const blob = encodeCustomWAV(state.currentAudio.samples, rate, bit, gainDb);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `gameso_${state.selectedEventId}_${rate/1000}k_${bit}bit.wav`; a.click();
  URL.revokeObjectURL(url);
};

document.getElementById("unbindEventBtn").onclick = () => unbindEvent(state.selectedEventId);

let clearArmTimer = null;
document.getElementById("clearAllBtn").onclick = () => {
  const btn = document.getElementById("clearAllBtn");
  if (btn.dataset.armed === "1") {
    clearTimeout(clearArmTimer);
    btn.dataset.armed = "";
    btn.textContent = "清空全部";
    clearAllBound();
    return;
  }
  btn.dataset.armed = "1";
  btn.textContent = "再点一次清空";
  clearArmTimer = setTimeout(() => {
    btn.dataset.armed = "";
    btn.textContent = "清空全部";
  }, 3000);
};

document.getElementById("bindEventBtn").onclick = () => {
  lastBoundFlashId = state.selectedEventId;
  state.boundMap[state.selectedEventId] = state.jingleId
    ? { jingleId: state.jingleId, jingleLabel: state.jingleLabel, jingleNotes: state.jingleNotes }
    : { baseParams: { ...state.baseParams }, mod: { ...state.mod }, seed: state.seed };
  saveBoundMap();
  updateExportButtonLabel(); updateStatusPill(); renderEventTree();
  replayCurrentSound();
};

document.getElementById("batchAgentBtn").onclick = () => {
  lastBoundFlashId = "__all__";
  const allIds = EVENT_GROUPS.flatMap(group => group.events.map(ev => ev.id));
  allIds.forEach(id => {
    const { ev } = findEvent(id);
    state.boundMap[id] = { baseParams: ev.genParams(), mod: { pitch: 1.0, grit: 60, len: 1.0 }, seed: Math.floor(1000 + Math.random() * 8999) };
  });
  saveBoundMap();
  updateExportButtonLabel(); updateStatusPill(); renderEventTree();
  document.getElementById("aiParseBanner").textContent =
    `✦ 已一键选用全部 ${allIds.length} 个动作，整套音效包就绪，可点任意动作试听或直接导出`;
};

/* ==========================================================================
   10. 导出弹窗与 JSZip 打包 + 爱猹收权益校验
   ========================================================================== */
const ICON_FOLDER = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="4" width="7" height="2" fill="#4B8B6F"/><rect x="1" y="6" width="16" height="10" fill="#4B8B6F"/><rect x="2" y="7" width="14" height="8" fill="#E2F1E8"/></svg>';
const ICON_FILE = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="1" width="12" height="16" fill="#4B8B6F"/><rect x="4" y="2" width="10" height="14" fill="#FCFBF7"/><rect x="6" y="5" width="6" height="1" fill="#7C8780"/><rect x="6" y="8" width="6" height="1" fill="#7C8780"/><rect x="6" y="11" width="4" height="1" fill="#7C8780"/></svg>';
const ICON_CHIP = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="2" width="14" height="14" fill="#4B8B6F"/><rect x="3" y="3" width="12" height="12" fill="#FCFBF7"/><rect x="5" y="6" width="2" height="6" fill="#4B8B6F"/><rect x="8" y="5" width="2" height="8" fill="#32644E"/><rect x="11" y="6" width="2" height="6" fill="#4B8B6F"/></svg>';
const ICON_SHIELD = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="14" height="9" fill="#4B8B6F"/><rect x="4" y="10" width="10" height="3" fill="#4B8B6F"/><rect x="6" y="13" width="6" height="2" fill="#32644E"/><rect x="8" y="15" width="2" height="2" fill="#32644E"/></svg>';

/* 打包体积直接算真实值，不再按当前试听那一条的时长估。
   16 条动作长短差三十倍，拿一条乘 16 会差出两倍多。
   实测 16 条打包只花五十毫秒，这个价买准数很划算。 */
let exportSizeToken = 0;

async function refreshExportSize() {
  const el = document.getElementById("estTotalKb");
  if (!el) return;
  const token = ++exportSizeToken;
  // 已经有数就先留着，算完再替换，避免每次打开弹窗闪一下「计算中」
  if (!/[0-9]/.test(el.textContent)) el.textContent = "计算中…";
  try {
    const { blob, count } = await buildExportZip();
    if (token !== exportSizeToken) return;   // 期间选择或格式又变了，丢弃这次结果
    el.textContent = `${(blob.size / 1024).toFixed(1)} kB（${count} 条 WAV 打包后）`;
  } catch (err) {
    if (token !== exportSizeToken) return;
    el.textContent = "算不出来，点下载看实际大小";
  }
}

function refreshExportPreview() {
  const keys = Object.keys(state.boundMap);
  const count = keys.length || 1;
  const { rate, bit } = state.exportSpec;
  refreshExportSize();
  document.getElementById("estUseCase").textContent =
    (bit === 8 || rate <= 11025) ? "微信小游戏 / H5 极小包 / 复古掌机" : "Unity / Godot / 桌面端";
  const payBtn = document.getElementById("payAndDownloadBtn");
  if (payBtn) {
    const n = exportCount();
    if (n <= FREE_EXPORT_MAX) payBtn.textContent = `免费下载 ZIP（${n} 条）`;
    else if (isLicensed()) payBtn.textContent = `下载 ZIP（已买断 · ${n} 条）`;
    else payBtn.textContent = "支付宝支付 ¥9.9 · 解锁工程化打包";
  }
  const modalNote = document.querySelector(".modal-note");
  if (modalNote) {
    if (exportNeedsPayment() && isLicensed()) {
      modalNote.textContent = `已买断：这个浏览器导出不再收费。当前 ${exportCount()} 条，含 mapping.json、GamesoAudio.cs 与 CC0 授权书。`;
    } else if (exportNeedsPayment()) {
      modalNote.textContent = `当前 ${exportCount()} 条，6 条及以上走打包价 ¥9.9 一次买断。买断后这个浏览器再导出不再收费，含 mapping.json、GamesoAudio.cs 与 CC0 授权书；单条 WAV 始终免费。`;
    } else {
      modalNote.textContent = `当前 ${exportCount()} 条，6 条以内免费打包导出，含 mapping.json、GamesoAudio.cs 与 CC0 授权书。`;
    }
  }

  document.getElementById("exportSummary").textContent = keys.length
    ? `已选用 ${keys.length} 个动作 · ${keys.length > FREE_EXPORT_MAX ? (isLicensed() ? "已买断，直接导出" : "打包 ¥9.9 一次买断") : "免费额度内，可直接导出"} · 含 mapping.json + Unity 脚本 + CC0 授权`
    : `尚未选用动作，将只导出当前试听中的「${findEvent(state.selectedEventId).ev.label}」，属于免费额度`;

  const list = keys.length ? keys : [state.selectedEventId];
  const sampleName = `sfx_${list[0]}.wav`;
  const fmt = `${rate / 1000}k / ${bit}-bit`;
  const rows = [
    { icon: ICON_FOLDER, name: "wav/", desc: `${count} 条音效（${fmt}，${sampleName} 等）` },
    { icon: ICON_FILE, name: "mapping.json", desc: "动作映射与声学参数配方，可原音复现" },
    { icon: ICON_CHIP, name: "GamesoAudio.cs", desc: "Unity 一键挂载脚本，拖入即用" },
    { icon: ICON_SHIELD, name: "LICENSE.txt", desc: "CC0 商业游戏授权书" }
  ];
  document.getElementById("exportCodePreview").innerHTML = rows.map(row => `
        <div class="zip-row">
          <span class="zip-ico">${row.icon}</span>
          <span class="zip-name">${row.name}</span>
          <span class="zip-desc">${row.desc}</span>
        </div>`).join("");
  updateTelemetryUI();
}

document.querySelectorAll("#rateGroup .seg-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll("#rateGroup .seg-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active"); state.exportSpec.rate = Number(btn.dataset.rate); refreshExportPreview();
  };
});
document.querySelectorAll("#bitGroup .seg-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll("#bitGroup .seg-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active"); state.exportSpec.bit = Number(btn.dataset.bit); refreshExportPreview();
  };
});

/* 接口地址跟随页面所在路径，部署到子路径（如 /gameso/）时不用改代码。
   根目录访问时 base 为空，子路径访问时取到 "/gameso"。 */
const API_BASE_PATH = (() => {
  const path = location.pathname || "/";
  const trimmed = path.replace(/\/[^/]*$/, "");
  return trimmed === "/" ? "" : trimmed;
})();
const PAY_API_BASE = window.GAMESO_PAY_API
  || ((location.protocol === "http:" || location.protocol === "https:")
    ? location.origin + API_BASE_PATH
    : "http://127.0.0.1:8787");

let payPollTimer = null;

/* 展示版开关：site-config.js 里 exportEnabled 写成 false 时，
   页面不出现任何导出与付费入口，付款二维码一并收起。
   缺省是开启，只有显式写 false 才关闭，改回来不用动别处代码。 */
const EXPORT_ENABLED = !(window.GAMESO_SITE_CONFIG && window.GAMESO_SITE_CONFIG.exportEnabled === false);

function applyDisplayMode() {
  if (EXPORT_ENABLED) return;
  ["openExportBtn", "earlyBirdBtn", "downloadSingleWavBtn", "payAndDownloadBtn", "payQr", "payLinkBtn", "recheckBtn"]
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });
  const payPanel = document.getElementById("payPanel");
  if (payPanel) payPanel.style.display = "none";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function stopPayPolling() {
  if (payPollTimer) { clearInterval(payPollTimer); payPollTimer = null; }
}

function setPayStatus(text, isError) {
  const el = document.getElementById("payStatus");
  if (!el) return;
  el.textContent = text || "";
  el.classList.toggle("is-error", Boolean(isError));
}

function setPayHint(html) {
  const el = document.getElementById("payHint");
  if (el) el.innerHTML = html || "";
}

function setPayMode(on) {
  const codeEl = document.getElementById("exportCodePreview");
  const payBtn = document.getElementById("payAndDownloadBtn");
  if (codeEl) codeEl.style.display = on ? "none" : "";
  if (payBtn) payBtn.style.display = on ? "none" : "";
  document.getElementById("payPanel").classList.toggle("show", on);
}

function resetPayPanel() {
  stopPayPolling();
  setPayMode(false);
  setPayStatus(""); setPayHint("");
  const link = document.getElementById("payLinkBtn");
  link.style.display = "none"; link.removeAttribute("href");
  const qr = document.getElementById("payQr");
  qr.style.display = "none"; qr.removeAttribute("src");
  document.querySelector(".pay-qr-box").classList.remove("has-qr");
  document.getElementById("recheckBtn").style.display = "none";
}

async function requestAccess() {
  let res;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    res = await fetch(`${PAY_API_BASE}/api/access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: ctrl.signal
    });
  } catch (err) {
    clearTimeout(timer);
    const e = new Error(err && err.name === "AbortError" ? "支付服务 15 秒没有响应，请重试" : "连不上本地支付服务");
    e.kind = err && err.name === "AbortError" ? "timeout" : "offline";
    throw e;
  }
  clearTimeout(timer);
  let data = {};
  try { data = await res.json(); } catch (err) {}
  if (!res.ok) {
    const e = new Error((data && data.message) || `支付服务返回 HTTP ${res.status}`);
    e.kind = res.status === 503 ? "not_configured" : "upstream";
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

function collectExportItems() {
  const keys = Object.keys(state.boundMap);
  const list = keys.length ? keys : [state.selectedEventId];
  return list.map(id => {
    const { ev, group } = findEvent(id);
    const bound = state.boundMap[id];
    const jingleId = (bound && bound.jingleId) || (!bound ? state.jingleId : null);
    if (jingleId) {
      const preset = getJingleById(jingleId);
      const notes = (preset && preset.notes)
        || (bound && Array.isArray(bound.jingleNotes) ? bound.jingleNotes : null)
        || state.jingleNotes
        || [];
      const recipe = {
        kind: "jingle",
        jingleId,
        label: (preset && preset.label) || (bound && bound.jingleLabel) || "游戏彩蛋",
        notes
      };
      return { id, label: ev.label, group: group.label, recipe, audio: synthesizeJingle(notes) };
    }
    const recipe = bound || { baseParams: { ...state.baseParams }, mod: { ...state.mod }, seed: state.seed };
    const audio = synthesizeJSFXR(recipe.baseParams, recipe.mod, recipe.seed);
    return { id, label: ev.label, group: group.label, recipe, audio };
  });
}

function buildUnityScript() {
  return `// GamesoAudio.cs —— 由 Gameso 音效包自动生成，可直接挂到场景里的 AudioSource 上。
using System.Collections.Generic;
using UnityEngine;

public class GamesoAudio : MonoBehaviour
{
    [System.Serializable]
    public class SfxEntry
    {
        public string eventId;
        public AudioClip clip;
    }

    public List<SfxEntry> clips = new List<SfxEntry>();

    private readonly Dictionary<string, AudioClip> map = new Dictionary<string, AudioClip>();
    private AudioSource source;

    void Awake()
    {
        source = GetComponent<AudioSource>();
        if (source == null) source = gameObject.AddComponent<AudioSource>();
        source.playOnAwake = false;
        foreach (var entry in clips)
        {
            if (entry != null && !string.IsNullOrEmpty(entry.eventId) && entry.clip != null)
                map[entry.eventId] = entry.clip;
        }
    }

    public void Play(string eventId)
    {
        AudioClip clip;
        if (map.TryGetValue(eventId, out clip) && clip != null)
            source.PlayOneShot(clip);
        else
            Debug.LogWarning("GamesoAudio: 未挂载音效 " + eventId);
    }
}
`;
}

function buildReadme(manifest) {
  return [
    "Gameso 游声 · 音乐组合包",
    "========================",
    "",
    `生成时间：${manifest.generated_at}`,
    `音效数量：${manifest.events.length}`,
    `格式：${manifest.format.sample_rate} Hz / ${manifest.format.bit_depth}-bit PCM WAV / 单声道 / Gain ${manifest.format.gain_db} dB`,
    "",
    "目录结构",
    "  wav/sfx_<event_id>.wav   每条动作的音效",
    "  mapping.json             动作到文件的映射、参数与 Seed",
    "  GamesoAudio.cs           Unity 挂载脚本",
    "  LICENSE.txt              授权说明",
    "",
    "在 Unity 里用",
    "  1. 把 wav 目录拖进 Assets/Audio/。",
    "  2. 把 GamesoAudio.cs 挂到带 AudioSource 的物体上。",
    "  3. 在 Inspector 的 clips 列表里按 mapping.json 添加 eventId 与对应 AudioClip。",
    "  4. 代码里调用 GetComponent<GamesoAudio>().Play(\"attack\") 即可。",
    "",
    "为什么能复现",
    "  普通音效由 mapping.json 里的 params + mod + seed 决定；游戏彩蛋由 jingle_id + notes 决定。",
    "  同一组数据在 Gameso 里重跑，得到同一条波形。",
    ""
  ].join("\n");
}

function buildLicense() {
  return [
    "Gameso 游声 音效包授权说明",
    "======================",
    "",
    "本包内 WAV 由 Gameso 程序化合成引擎在本地生成；常规音效基于 jsfxr（UNLICENSE，等同公有领域），游戏彩蛋使用本地方波序列合成器。",
    "随包发布的音频按 CC0 1.0 提供给购买者：可商用、可修改、可再分发，无需署名。",
    "",
    "包内不含第三方采样素材，也不含 AI 生成音乐的版权链路。",
    "GamesoAudio.cs 为随包附带的集成脚本，可自由用于你的游戏项目。",
    ""
  ].join("\n");
}

async function buildExportZip() {
  if (typeof JSZip === "undefined") throw new Error("JSZip 未加载，检查 web/vendor/jszip.min.js");
  const spec = { ...state.exportSpec };
  const items = collectExportItems();
  const zip = new JSZip();
  const wavFolder = zip.folder("wav");
  const events = [];

  for (const item of items) {
    const wavBlob = encodeCustomWAV(item.audio.samples, spec.rate, spec.bit, spec.gainDb);
    const fileName = `sfx_${item.id}.wav`;
    wavFolder.file(fileName, wavBlob);
    events.push({
      event_id: item.id,
      label: item.label,
      group: item.group,
      file: `wav/${fileName}`,
      duration_ms: Math.round(item.audio.duration * 1000),
      kind: item.recipe.kind || "jsfxr",
      seed: item.recipe.seed ?? null,
      params: item.recipe.baseParams || null,
      mod: item.recipe.mod || null,
      jingle_id: item.recipe.jingleId || null,
      notes: item.recipe.notes || null
    });
  }

  const manifest = {
    studio: "Gameso 游声",
    generated_at: new Date().toISOString(),
    format: { container: "RIFF/WAVE PCM", sample_rate: spec.rate, bit_depth: spec.bit, channels: 1, gain_db: spec.gainDb },
    license: "CC0 1.0 / Commercial Game Ready",
    events
  };

  zip.file("mapping.json", JSON.stringify(manifest, null, 2));
  zip.file("README.txt", buildReadme(manifest));
  zip.file("LICENSE.txt", buildLicense());
  zip.file("GamesoAudio.cs", buildUnityScript());

  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { blob, count: events.length };
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const LICENSED_KEY = "gameso_licensed_v1";

function isLicensed() {
  try { return localStorage.getItem(LICENSED_KEY) === "1"; } catch (err) { return false; }
}

function setLicensed(on) {
  try {
    if (on) localStorage.setItem(LICENSED_KEY, "1");
    else localStorage.removeItem(LICENSED_KEY);
  } catch (err) {}
}

/* 早鸟全站解锁：复用打包买断的权益位，同时单独记一个标记，
   以后新增游戏类型时可以直接用它判断是否已解锁全站。 */
const EARLY_BIRD_CONFIG = (window.GAMESO_SITE_CONFIG && window.GAMESO_SITE_CONFIG.earlyBird) || {};
const EARLY_BIRD_STORAGE_KEY = EARLY_BIRD_CONFIG.storageKey || "gameso_earlybird_unlocked_v1";

function isEarlyBirdUnlocked() {
  if (isLicensed()) return true;
  try { return localStorage.getItem(EARLY_BIRD_STORAGE_KEY) === "1"; } catch (err) { return false; }
}

function unlockEarlyBird() {
  setLicensed(true);
  try { localStorage.setItem(EARLY_BIRD_STORAGE_KEY, "1"); } catch (err) {}
  refreshEarlyBirdState();
  refreshExportPreview();
}

const FREE_EXPORT_MAX = 5;

function exportCount() {
  const keys = Object.keys(state.boundMap);
  return keys.length || 1;
}

function exportNeedsPayment() {
  return exportCount() > FREE_EXPORT_MAX;
}

async function downloadPack(isFree = false) {
  if (!EXPORT_ENABLED) return;
  if (!isFree) setLicensed(true);
  stopPayPolling();
  document.getElementById("payLinkBtn").style.display = "none";
  document.getElementById("recheckBtn").style.display = "none";
  document.getElementById("payQr").style.display = "none";
  const qrBox = document.querySelector(".pay-qr-box");
  if (qrBox) qrBox.classList.remove("has-qr");
  setPayStatus(isFree
    ? `当前 ${exportCount()} 条，属于免费额度，正在打包 WAV + mapping.json + GamesoAudio.cs + CC0 授权书…`
    : "权益已校验，正在打包 WAV + mapping.json + GamesoAudio.cs + CC0 授权书…");
  setPayHint("");
  try {
    const { blob, count } = await buildExportZip();
    const spec = state.exportSpec;
    triggerDownload(blob, `gameso_sfx_pack_${count}events_${spec.rate / 1000}k_${spec.bit}bit.zip`);
    setPayStatus(`已生成 ZIP（${count} 条音效 / ${(blob.size / 1024).toFixed(1)} kB），下载已开始。`);
  } catch (err) {
    setPayStatus(`打包失败：${err.message}`, true);
  }
}

function renderPurchase(purchase) {
  if (!purchase || !purchase.url) {
    setPayStatus("平台要求先付款，但没有返回购买入口，请稍后重试。", true);
    return;
  }
  setPayStatus("¥9.9 买断工程化打包：WAV + mapping.json + GamesoAudio.cs + CC0 授权书。付款完成后自动校验权益并开始下载。");
  const link = document.getElementById("payLinkBtn");
  link.href = purchase.url;
  link.style.display = "";
  if (purchase.qr_code_url) {
    const qr = document.getElementById("payQr");
    qr.src = purchase.qr_code_url;
    qr.style.display = "";
    document.querySelector(".pay-qr-box").classList.add("has-qr");
  }
  document.getElementById("recheckBtn").style.display = "";
  setPayHint("付款在支付宝里完成，回来点「我已支付」即可；页面也会每 5 秒自动重查一次。");
  stopPayPolling();
  payPollTimer = setInterval(() => { recheckEntitlement(true); }, 5000);
}

function renderPayError(err) {
  const kind = err && err.kind;
  if (kind === "offline") {
    setPayStatus("连不上本地支付服务。", true);
    setPayHint('先在项目根目录运行 <code>python3 pay/server.py</code>，再打开 <code>http://127.0.0.1:8787/</code>。爱猹收密钥只放在服务端，不进页面。');
    return;
  }
  if (kind === "not_configured") {
    setPayStatus("支付服务已启动，但还没配置爱猹收密钥。", true);
    setPayHint('照 <code>pay/.env.local.example</code> 填 <code>PAY_API_KEY</code> 与 <code>PAY_ENTITLEMENT_ID</code>，重启服务后再试。');
    return;
  }
  const trace = err && err.data && err.data.trace_id
    ? `（trace_id: <code>${escapeHtml(err.data.trace_id)}</code>）`
    : "";
  setPayStatus((err && err.message) || "支付校验失败。", true);
  setPayHint(`已按失败关闭处理，不放行下载。${trace}`);
}

async function recheckEntitlement(silent) {
  try {
    const data = await requestAccess();
    if (data.access === "granted") { await downloadPack(); return true; }
    if (!silent) {
      if (data.access === "purchase_required") setPayStatus("还没查到权益，完成付款后会自动继续。");
      else setPayStatus(`当前不可用：${(data.reason && (data.reason.message || data.reason.code)) || data.access}`, true);
    }
    return false;
  } catch (err) {
    if (!silent) renderPayError(err);
    return false;
  }
}

async function handlePayAndDownload() {
  if (!EXPORT_ENABLED) return;
  const btn = document.getElementById("payAndDownloadBtn");

  if (!exportNeedsPayment()) {
    resetPayPanel();
    setPayMode(true);
    btn.disabled = true;
    try {
      await downloadPack(true);
    } finally {
      btn.disabled = false;
      refreshExportPreview();
    }
    return;
  }

  // 本地已买断（含早鸟解锁码）时直接打包，不再向服务端重复要购买入口。
  if (isLicensed()) {
    resetPayPanel();
    setPayMode(true);
    btn.disabled = true;
    try {
      await downloadPack();
    } finally {
      btn.disabled = false;
      refreshExportPreview();
    }
    return;
  }

  resetPayPanel();
  setPayMode(true);
  setPayStatus("正在获取购买入口…");
  setPayHint("");
  btn.disabled = true;
  btn.textContent = "校验权益中…";
  try {
    const data = await requestAccess();
    if (data.access === "granted") { await downloadPack(); }
    else if (data.access === "purchase_required") { renderPurchase(data.purchase); }
    else if (data.access === "unavailable") {
      const reason = data.reason || {};
      setPayStatus(`当前不可用：${reason.message || reason.code || "unavailable"}`, true);
    } else {
      setPayStatus("未识别的权益状态，已按失败关闭处理。", true);
    }
  } catch (err) {
    renderPayError(err);
  } finally {
    btn.disabled = false;
    refreshExportPreview();
  }
}

if (new URLSearchParams(location.search).get("dev") === "1") {
  const devBtn = document.getElementById("devResetBtn");
  if (devBtn) {
    devBtn.style.display = "";
    devBtn.onclick = async () => {
      try {
        await fetch(`${PAY_API_BASE}/api/dev/new-user`, { method: "POST" });
        setLicensed(false);
        setPayStatus("已换成新的测试用户，正在重查权益…");
        await recheckEntitlement(false);
      } catch (err) {
        setPayStatus("重置失败，确认本地服务在运行。", true);
      }
    };
  }
}

/* ==========================================================================
   12. 关于我 / Bug 反馈 / 早鸟解锁
   ========================================================================== */
const SITE_CONFIG = window.GAMESO_SITE_CONFIG || {};
const DEV_INFO = SITE_CONFIG.developer || {};
const FEEDBACK_INFO = SITE_CONFIG.feedback || {};

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("open");
  document.body.classList.add("has-modal");
  const closeBtn = el.querySelector(".modal-close");
  if (closeBtn) setTimeout(() => closeBtn.focus(), 30);
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === "exportModal") stopPayPolling();
  el.classList.remove("open");
  if (!document.querySelector(".modal-backdrop.open")) document.body.classList.remove("has-modal");
}

function setText(id, value) {
  if (!value) return;
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function initSiteInfoModals() {
  setText("aboutModalTitle", DEV_INFO.title);
  setText("aboutEyebrow", DEV_INFO.eyebrow);
  setText("aboutIntro", DEV_INFO.intro);
  setText("aboutXhs", DEV_INFO.xiaohongshu);
  setText("aboutFootnote", DEV_INFO.footnote);

  const homepage = document.getElementById("aboutHomepage");
  if (homepage && DEV_INFO.homepage) {
    homepage.href = DEV_INFO.homepage;
    homepage.textContent = `${DEV_INFO.homepageLabel || DEV_INFO.homepage} ↗`;
  }

  setText("feedbackModalTitle", FEEDBACK_INFO.title);
  setText("feedbackEyebrow", FEEDBACK_INFO.eyebrow);
  setText("feedbackIntro", FEEDBACK_INFO.intro);
  setText("wechatNote", FEEDBACK_INFO.wechatNote);
  setText("feedbackTip", FEEDBACK_INFO.tip);

  const qrImg = document.getElementById("wechatQrImg");
  const qrPlaceholder = document.getElementById("wechatQrPlaceholder");
  if (qrImg && qrPlaceholder) {
    if (FEEDBACK_INFO.wechatQr) {
      qrImg.onload = () => { qrImg.hidden = false; qrPlaceholder.hidden = true; };
      qrImg.onerror = () => { qrImg.hidden = true; qrPlaceholder.hidden = false; };
      qrImg.src = FEEDBACK_INFO.wechatQr;
    } else {
      qrImg.hidden = true;
      qrPlaceholder.hidden = false;
    }
  }

  const email = document.getElementById("feedbackEmail");
  if (email) {
    if (FEEDBACK_INFO.email) {
      email.href = `mailto:${FEEDBACK_INFO.email}`;
      email.textContent = FEEDBACK_INFO.email;
      email.classList.remove("is-placeholder");
    } else {
      email.href = "#";
      email.textContent = "待填写（占位）";
      email.classList.add("is-placeholder");
      email.onclick = e => {
        e.preventDefault();
        showToast("邮箱还没填，先在微信里联系我吧");
      };
    }
  }

  setText("earlyBirdPrice", EARLY_BIRD_CONFIG.price || "9.9");
}

function refreshEarlyBirdState() {
  const unlocked = isEarlyBirdUnlocked();
  const entry = document.getElementById("earlyBirdBtn");
  if (entry) {
    entry.classList.toggle("is-unlocked", unlocked);
    const badge = entry.querySelector(".earlybird-badge");
    const strong = entry.querySelector(".earlybird-text strong");
    if (badge) badge.textContent = unlocked ? "✓" : `¥${EARLY_BIRD_CONFIG.price || "9.9"}`;
    if (strong) strong.textContent = unlocked ? "全站音包已解锁" : "早鸟解锁";
  }

  const payLink = document.getElementById("earlyBirdPayLink");
  const hint = document.getElementById("earlyBirdPayHint");
  if (!payLink) return;

  const payUrl = String(EARLY_BIRD_CONFIG.payUrl || "").trim();
  if (unlocked) {
    payLink.removeAttribute("href");
    payLink.removeAttribute("target");
    payLink.textContent = "已解锁全站音包";
    payLink.classList.remove("is-pending");
    payLink.classList.add("is-disabled");
    payLink.setAttribute("aria-disabled", "true");
    if (hint) hint.textContent = "当前浏览器已解锁，导出不再收费，未来新增品类也会自动包含。";
  } else if (payUrl) {
    payLink.href = payUrl;
    payLink.target = "_blank";
    payLink.textContent = `支付宝支付 ¥${EARLY_BIRD_CONFIG.price || "9.9"}`;
    payLink.classList.remove("is-disabled", "is-pending");
    payLink.removeAttribute("aria-disabled");
    if (hint) hint.textContent = "付款完成后回到本页，输入开发者发放的解锁码即可解锁。";
  } else {
    payLink.removeAttribute("href");
    payLink.textContent = `支付宝支付 ¥${EARLY_BIRD_CONFIG.price || "9.9"}（待接入）`;
    payLink.classList.remove("is-disabled");
    payLink.classList.add("is-pending");
    payLink.removeAttribute("aria-disabled");
    if (hint) hint.textContent = "收款链接还没接入，先用解锁码跑通流程。";
  }
}

function openEarlyBirdModal() {
  const status = document.getElementById("redeemStatus");
  if (status) {
    status.textContent = "";
    status.className = "redeem-status";
  }
  refreshEarlyBirdState();
  openModal("earlyBirdModal");
}

function redeemEarlyBirdCode() {
  const input = document.getElementById("redeemInput");
  const status = document.getElementById("redeemStatus");
  if (!input || !status) return;
  const raw = input.value.trim();
  if (!raw) {
    status.textContent = "先输入兑换码 / 解锁码。";
    status.className = "redeem-status is-error";
    input.focus();
    return;
  }
  const codes = Array.isArray(EARLY_BIRD_CONFIG.unlockCodes) ? EARLY_BIRD_CONFIG.unlockCodes : [];
  const hit = codes.some(code => String(code).trim().toUpperCase() === raw.toUpperCase());
  if (!hit) {
    status.textContent = "兑换码不对，检查一下大小写，或通过微信联系开发者。";
    status.className = "redeem-status is-error";
    return;
  }
  unlockEarlyBird();
  status.textContent = "解锁成功：全站音包已开通，导出不再收费。";
  status.className = "redeem-status is-success";
  input.value = "";
  showToast("解锁成功，全站音包已开通");
}

document.getElementById("aboutBtn").onclick = () => openModal("aboutModal");
document.getElementById("feedbackBtn").onclick = () => openModal("feedbackModal");
document.getElementById("earlyBirdBtn").onclick = openEarlyBirdModal;
document.getElementById("redeemBtn").onclick = redeemEarlyBirdCode;
document.getElementById("redeemInput").onkeydown = e => {
  if (e.key === "Enter") {
    e.preventDefault();
    redeemEarlyBirdCode();
  }
};
document.getElementById("earlyBirdPayLink").onclick = e => {
  if (isEarlyBirdUnlocked()) {
    e.preventDefault();
    return;
  }
  if (!String(EARLY_BIRD_CONFIG.payUrl || "").trim()) {
    e.preventDefault();
    showToast("收款链接还没接入，先用解锁码跑通流程");
  }
};

document.querySelectorAll("[data-close-modal]").forEach(btn => {
  btn.onclick = () => {
    const backdrop = btn.closest(".modal-backdrop");
    if (backdrop) closeModal(backdrop.id);
  };
});

document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
  backdrop.addEventListener("click", e => {
    if (e.target !== backdrop) return;
    closeModal(backdrop.id);
  });
});

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  const open = document.querySelector(".modal-backdrop.open");
  if (open) closeModal(open.id);
});

function isTextEntryTarget(target) {
  if (!target) return false;
  const tag = (target.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (document.querySelector(".modal-backdrop.open")) return;
  if (isTextEntryTarget(e.target)) return;
  if (e.code === "Space") {
    e.preventDefault();
    replayCurrentSound();
  } else if (e.key === "r" || e.key === "R") {
    e.preventDefault();
    rollNewSoundForEvent(state.selectedEventId, true, { forceNew: true });
  }
});

document.getElementById("recheckBtn").onclick = () => recheckEntitlement(false);
document.getElementById("openExportBtn").onclick = () => {
  if (!EXPORT_ENABLED) return;
  resetPayPanel();
  refreshExportPreview();
  document.getElementById("exportModal").classList.add("open");
};
document.getElementById("closeModalBtn").onclick = () => {
  stopPayPolling();
  document.getElementById("exportModal").classList.remove("open");
};
document.getElementById("payAndDownloadBtn").onclick = handlePayAndDownload;

window.__gameso = { buildExportZip, requestAccess, downloadPack };

applyDisplayMode();

// 初始化
const initialEvent = findEvent(state.selectedEventId);
state.selectedEventId = initialEvent.ev.id;
state.baseParams = initialEvent.ev.genParams();
state.currentAudio = synthesizeJSFXR(state.baseParams, state.mod, state.seed);
computeCachedWaveformBars(state.currentAudio.samples);
loadTuneCache();
loadBoundMap();
initSiteInfoModals();
refreshEarlyBirdState();
updateHudBars();
setInterval(() => {
  let changed = false;
  if (state.mp < state.mpMax && Date.now() >= state.mpRegenPauseUntil) {
    state.mp = Math.min(state.mpMax, state.mp + MP_REGEN_PER_SEC);
    changed = true;
  }
  if (state.enemyMp < state.enemyMpMax && Date.now() >= state.enemyMpRegenPauseUntil) {
    state.enemyMp = Math.min(state.enemyMpMax, state.enemyMp + 3);
    changed = true;
  }
  if (changed) updateHudBars();
}, 1000);
renderGameTypeTabs();
updateExportButtonLabel();
updateStatusPill();
renderEventTree();
renderVibeChips(initialEvent.ev.vibes || DEFAULT_VIBES);
syncSliders();
updateTelemetryUI();
drawOscilloscope(0);
requestAnimationFrame(renderStage);