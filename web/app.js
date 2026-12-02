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

const rnd = (min, max) => min + Math.random() * (max - min);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* ==========================================================================
   2. 12 核心动作 + 专属 JSFXR 声学参考配方
   ========================================================================== */
const EVENT_GROUPS = [
  {
    id: "combat", label: "战斗 Combat", color: "#D68A54",
    events: [
      {
        id: "attack", label: "普通攻击", recipeDesc: "步进噪波 + 下坠方波 + 高通滤波",
        vibes: ["标准挥砍", "金属破风", "轻脆刀锋", "连环快斩"],
        genParams: () => ({
          wave: pick([0, 1, 3]), baseFreq: rnd(0.28, 0.56), minFreq: 0.05,
          slide: rnd(-0.55, -0.25), deltaSlide: rnd(-0.15, 0),
          attack: 0, sustain: rnd(0.03, 0.10), punch: rnd(0.35, 0.65), decay: rnd(0.10, 0.22),
          duty: rnd(0.2, 0.65), dutySweep: rnd(-0.2, 0.2),
          arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.65, 1.0), hpFilter: rnd(0.12, 0.30),
          phaser: rnd(-0.1, 0.1), phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "heavy", label: "重击爆炸", recipeDesc: "低频步进噪波 + 相位器 + 低通滚降",
        vibes: ["重剑破甲", "低频轰击", "震屏巨爆", "闷雷砸地"],
        genParams: () => ({
          wave: 3, baseFreq: rnd(0.08, 0.24), minFreq: 0,
          slide: rnd(-0.35, -0.05), deltaSlide: rnd(-0.1, 0.05),
          attack: 0, sustain: rnd(0.12, 0.30), punch: rnd(0.5, 0.85), decay: rnd(0.32, 0.58),
          duty: 0.5, dutySweep: 0,
          arpMod: 0, arpSpeed: 0, vibDepth: rnd(0, 0.25), vibSpeed: rnd(0, 0.3),
          lpFilter: rnd(0.35, 0.75), hpFilter: 0,
          phaser: rnd(-0.35, 0.35), phaserSweep: rnd(-0.25, 0.1), repeat: Math.random() > 0.5 ? rnd(0.3, 0.6) : 0
        })
      },
      {
        id: "shoot", label: "远程射击", recipeDesc: "可变占空比方波 + 高速下滑扫频",
        vibes: ["清脆频闪", "破空锐响", "轻快连射", "高频掠过"],
        genParams: () => ({
          wave: pick([0, 1]), baseFreq: rnd(0.45, 0.85), minFreq: rnd(0.08, 0.2),
          slide: rnd(-0.55, -0.22), deltaSlide: rnd(-0.25, -0.05),
          attack: 0, sustain: rnd(0.08, 0.18), punch: rnd(0.1, 0.35), decay: rnd(0.12, 0.28),
          duty: rnd(0.15, 0.6), dutySweep: rnd(-0.3, 0.3),
          arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: 1.0, hpFilter: rnd(0.05, 0.22), phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "block", label: "格挡弹反", recipeDesc: "高频金属方波 + 瞬间上扬琶音",
        vibes: ["金属格挡", "叮当反弹", "硬质盾撞", "清脆回弹"],
        genParams: () => ({
          wave: pick([0, 4]), baseFreq: rnd(0.48, 0.78), minFreq: 0.1,
          slide: rnd(-0.12, 0.10), deltaSlide: 0,
          attack: 0, sustain: rnd(0.04, 0.09), punch: rnd(0.4, 0.7), decay: rnd(0.15, 0.32),
          duty: rnd(0.12, 0.35), dutySweep: 0.15,
          arpMod: rnd(0.28, 0.55), arpSpeed: rnd(0.68, 0.85),
          vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: rnd(0.25, 0.45),
          phaser: 0, phaserSweep: 0, repeat: 0
        })
      }
    ]
  },
  {
    id: "move", label: "移动 Movement", color: "#4B8B6F",
    events: [
      {
        id: "jump", label: "跳跃", recipeDesc: "纯净方波 + 平滑上扬滑音",
        vibes: ["经典弹跳", "轻盈二段跳", "喷气推进", "短促利落"],
        genParams: () => ({
          wave: 0, baseFreq: rnd(0.22, 0.42), minFreq: 0,
          slide: rnd(0.18, 0.38), deltaSlide: rnd(0, 0.08),
          attack: 0, sustain: rnd(0.08, 0.20), punch: 0, decay: rnd(0.14, 0.28),
          duty: rnd(0.22, 0.55), dutySweep: rnd(-0.1, 0.1),
          arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.75, 1.0), hpFilter: rnd(0, 0.1), phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "land", label: "落地", recipeDesc: "极短促低通滤波闷响",
        vibes: ["闷响着地", "尘土震颤", "轻巧落定", "重靴砸地"],
        genParams: () => ({
          wave: 3, baseFreq: rnd(0.10, 0.22), minFreq: 0,
          slide: rnd(-0.4, -0.15), deltaSlide: 0,
          attack: 0, sustain: rnd(0.01, 0.04), punch: rnd(0.3, 0.5), decay: rnd(0.07, 0.14),
          duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.18, 0.38), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "dash", label: "冲刺闪避", recipeDesc: "高通气流噪波 + 急速扫频",
        vibes: ["破空疾掠", "气流撕裂", "风声残留", "短促冲刺"],
        genParams: () => ({
          wave: 3, baseFreq: rnd(0.45, 0.75), minFreq: 0.1,
          slide: rnd(-0.35, 0.25), deltaSlide: -0.1,
          attack: rnd(0.01, 0.04), sustain: rnd(0.05, 0.12), punch: 0.2, decay: rnd(0.12, 0.22),
          duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: 0.9, hpFilter: rnd(0.35, 0.60), phaser: rnd(0.1, 0.3), phaserSweep: -0.2, repeat: 0
        })
      },
      {
        id: "footstep", label: "脚步奔跑", recipeDesc: "极短低频噪波 + 快速衰减",
        vibes: ["轻快脚步", "沙土摩擦", "厚重踏步", "草叶沙响"],
        genParams: () => ({
          wave: 3, baseFreq: rnd(0.10, 0.20), minFreq: 0,
          slide: rnd(-0.24, -0.10), deltaSlide: 0,
          attack: 0, sustain: rnd(0.004, 0.014), punch: rnd(0.15, 0.35), decay: rnd(0.04, 0.09),
          duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.18, 0.36), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      }
    ]
  },
  {
    id: "magic", label: "状态与魔法 MAGIC", color: "#8E78B8",
    events: [
      {
        id: "magic", label: "魔法释放", recipeDesc: "三角/正弦波 + 强颤音 + 相位扫频",
        vibes: ["奥术嗡鸣", "咏唱升调", "秘法迸发", "幽紫回响"],
        genParams: () => ({
          wave: pick([2, 4, 0]), baseFreq: rnd(0.32, 0.62), minFreq: 0.08,
          slide: rnd(-0.18, 0.22), deltaSlide: rnd(-0.08, 0.08),
          attack: rnd(0.02, 0.08), sustain: rnd(0.18, 0.34), punch: rnd(0.15, 0.4), decay: rnd(0.25, 0.48),
          duty: rnd(0.3, 0.6), dutySweep: 0.2,
          arpMod: Math.random() > 0.4 ? rnd(0.15, 0.4) : 0, arpSpeed: rnd(0.45, 0.7),
          vibDepth: rnd(0.25, 0.6), vibSpeed: rnd(0.35, 0.7),
          lpFilter: rnd(0.65, 1.0), hpFilter: 0.05, phaser: rnd(0.15, 0.4), phaserSweep: rnd(-0.2, 0.2), repeat: 0
        })
      },
      {
        id: "heal", label: "治疗回复", recipeDesc: "温暖正弦波 + 上行琶音 + 轻柔颤音",
        vibes: ["温暖回升", "柔和泛音", "泉涌清亮", "圣光扩散"],
        genParams: () => ({
          wave: pick([2, 4]), baseFreq: rnd(0.38, 0.56), minFreq: 0,
          slide: rnd(0.08, 0.22), deltaSlide: 0,
          attack: rnd(0.04, 0.10), sustain: rnd(0.18, 0.32), punch: 0, decay: rnd(0.28, 0.46),
          duty: 0.5, dutySweep: 0, arpMod: rnd(0.22, 0.42), arpSpeed: rnd(0.48, 0.68),
          vibDepth: rnd(0.12, 0.28), vibSpeed: rnd(0.3, 0.55),
          lpFilter: 0.9, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "hurt", label: "角色受伤", recipeDesc: "锯齿/噪波混合 + 陡峭下坠",
        vibes: ["短促痛呼", "沉闷受击", "尖锐刺入", "闷哼倒退"],
        genParams: () => ({
          wave: pick([1, 3]), baseFreq: rnd(0.26, 0.52), minFreq: 0.04,
          slide: rnd(-0.65, -0.32), deltaSlide: -0.1,
          attack: 0, sustain: rnd(0.04, 0.10), punch: rnd(0.45, 0.75), decay: rnd(0.12, 0.24),
          duty: rnd(0.2, 0.5), dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.55, 0.95), hpFilter: rnd(0.08, 0.2), phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "death", label: "角色阵亡", recipeDesc: "低频下行长滑音 + 缓慢崩解",
        vibes: ["长音下坠", "崩解消散", "悲壮收尾", "沉重落幕"],
        genParams: () => ({
          wave: pick([1, 3]), baseFreq: rnd(0.34, 0.52), minFreq: 0,
          slide: rnd(-0.56, -0.34), deltaSlide: rnd(-0.12, -0.04),
          attack: 0, sustain: rnd(0.20, 0.36), punch: rnd(0.10, 0.30), decay: rnd(0.45, 0.75),
          duty: rnd(0.3, 0.5), dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: rnd(0, 0.2), vibSpeed: rnd(0.2, 0.4),
          lpFilter: rnd(0.38, 0.68), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      }
    ]
  },
  {
    id: "feedback", label: "反馈与界面 FEEDBACK", color: "#D2A83E",
    events: [
      {
        id: "coin", label: "金币拾取", recipeDesc: "8-Bit 方波 + 二段上行琶音跳频",
        vibes: ["双音叮当", "宝石高音", "街机加分", "温暖提示"],
        genParams: () => ({
          wave: 0, baseFreq: rnd(0.52, 0.78), minFreq: 0, slide: 0, deltaSlide: 0,
          attack: 0, sustain: rnd(0.04, 0.12), punch: rnd(0.25, 0.55), decay: rnd(0.18, 0.38),
          duty: rnd(0.35, 0.55), dutySweep: 0,
          arpMod: rnd(0.28, 0.55), arpSpeed: rnd(0.55, 0.75),
          vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "powerup", label: "升级开箱", recipeDesc: "方波上行滑音 + 高频重触发闪烁",
        vibes: ["升级号角", "金色上扬", "光环扩散", "华丽收束"],
        genParams: () => ({
          wave: pick([0, 4]), baseFreq: rnd(0.26, 0.48), minFreq: 0,
          slide: rnd(0.16, 0.36), deltaSlide: 0.04,
          attack: 0, sustain: rnd(0.18, 0.34), punch: rnd(0.2, 0.45), decay: rnd(0.22, 0.42),
          duty: rnd(0.25, 0.55), dutySweep: 0.15,
          arpMod: rnd(0.25, 0.5), arpSpeed: rnd(0.45, 0.65),
          vibDepth: rnd(0.08, 0.22), vibSpeed: rnd(0.4, 0.65),
          lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: rnd(0.42, 0.68)
        })
      },
      {
        id: "kill", label: "怪物击杀", recipeDesc: "噪波爆点 + 快速下坠 + 短促闪烁",
        vibes: ["清脆击杀", "爆点收束", "爽快终结", "砰然消散"],
        genParams: () => ({
          wave: 3, baseFreq: rnd(0.42, 0.70), minFreq: 0.05,
          slide: rnd(-0.50, -0.20), deltaSlide: -0.08,
          attack: 0, sustain: rnd(0.02, 0.06), punch: rnd(0.50, 0.80), decay: rnd(0.10, 0.22),
          duty: 0.5, dutySweep: 0, arpMod: rnd(0, 0.25), arpSpeed: rnd(0.50, 0.70),
          vibDepth: 0, vibSpeed: 0,
          lpFilter: rnd(0.70, 1.0), hpFilter: rnd(0.15, 0.35), phaser: 0, phaserSweep: 0, repeat: 0
        })
      },
      {
        id: "ui", label: "UI 按钮确认", recipeDesc: "极短方波 + 单段上行跳频",
        vibes: ["清脆确认", "8-Bit 点击", "轻快选择", "界面反馈"],
        genParams: () => ({
          wave: 0, baseFreq: rnd(0.55, 0.80), minFreq: 0, slide: 0, deltaSlide: 0,
          attack: 0, sustain: rnd(0.015, 0.040), punch: rnd(0.10, 0.30), decay: rnd(0.04, 0.09),
          duty: 0.25, dutySweep: 0, arpMod: rnd(0.30, 0.50), arpSpeed: rnd(0.70, 0.90),
          vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
        })
      }
    ]
  }
];

function findEvent(id) {
  for (const g of EVENT_GROUPS) {
    const ev = g.events.find(e => e.id === id);
    if (ev) return { group: g, ev };
  }
  return { group: EVENT_GROUPS[0], ev: EVENT_GROUPS[0].events[0] };
}

/* ==========================================================================
   3. 确定性 JSFXR PCM 合成引擎 (同 Seed 每次结果完全锁定！)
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

    let out = (ssample / 8.0) * 0.48;
    if (out > 0.88) out = 0.88 + (out - 0.88) * 0.2;
    if (out < -0.88) out = -0.88 + (out + 0.88) * 0.2;
    if (Math.abs(out) >= 0.99) clippedCount++;
    out = Math.max(-0.96, Math.min(0.96, out));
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
   4. 状态管理
   ========================================================================== */
const state = {
  selectedEventId: "attack",
  variantNum: 1,
  seed: 4092,
  baseParams: null,
  mod: { pitch: 1.0, grit: 60, len: 1.0 },
  exportSpec: { rate: 44100, bit: 16, gainDb: 0 },
  currentAudio: null,
  cachedBars: [], // 缓存当前波形柱状高度，重听时绝不跳动变化
  boundMap: {},
  anim: { active: false, type: "attack", t: 0, enemyHp: 100, floatText: "" }
};

/* 已选音效自动存本地，刷新或重开页面不丢。只存参数与种子，不存音频。 */
const BOUND_STORAGE_KEY = "gameso_bound_pack_v1";

function saveBoundMap() {
  try {
    localStorage.setItem(BOUND_STORAGE_KEY, JSON.stringify(state.boundMap));
  } catch (err) {
    /* 隐私模式或配额满，静默放弃，不影响使用 */
  }
}

function loadBoundMap() {
  try {
    const raw = localStorage.getItem(BOUND_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    const restored = {};
    for (const [id, entry] of Object.entries(data)) {
      if (!entry || typeof entry !== "object") continue;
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
   5. 锁死波形示波器 (仅在重新合成时重算柱高，重听只扫金色进度条)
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
   6. 16-Bit 像素舞台渲染 (464 x 256)
   ========================================================================== */
function drawPixelCastle(ctx, x, y) {
  ctx.fillStyle = "#B7CEB9";
  ctx.fillRect(x + 12, y + 20, 48, 66); ctx.fillRect(x, y + 8, 16, 78);
  ctx.fillRect(x + 56, y + 8, 16, 78); ctx.fillRect(x + 26, y - 4, 20, 28);
  ctx.fillStyle = "#9EB9A2";
  ctx.fillRect(x + 2, y + 2, 12, 6); ctx.fillRect(x + 58, y + 2, 12, 6); ctx.fillRect(x + 30, y - 12, 12, 8);
  ctx.fillStyle = "#E4F0E3";
  ctx.fillRect(x + 6, y + 22, 4, 8); ctx.fillRect(x + 62, y + 22, 4, 8); ctx.fillRect(x + 34, y + 32, 4, 10);
}

function drawCloud(ctx, x, y, s) {
  ctx.fillStyle = "rgba(255, 254, 248, 0.9)";
  ctx.fillRect(x + s * 2, y, s * 4, s); ctx.fillRect(x + s, y + s, s * 6, s); ctx.fillRect(x, y + s * 2, s * 8, s);
  ctx.fillStyle = "#D5E5D6"; ctx.fillRect(x + s, y + s * 3, s * 6, s * 0.5);
}

function drawKnight(ctx, x, y, opts = {}) {
  const p = 3;
  ctx.save();
  ctx.translate(x + p * 3.5, y + p * 12);
  ctx.scale(opts.scaleX || 1, opts.scaleY || 1);
  ctx.translate(-(p * 3.5), -(p * 12));

  ctx.fillStyle = "rgba(39,52,46,0.18)"; ctx.fillRect(0, p * 12, p * 7, p);
  ctx.fillStyle = opts.hurt ? "#FFFFFF" : "#C96A5E"; ctx.fillRect(-p, p * 4, p * 2, p * 6);
  ctx.fillStyle = opts.hurt ? "#FFFFFF" : "#6A7C75"; ctx.fillRect(p, 0, p * 5, p * 4);
  ctx.fillStyle = "#8DA29A"; ctx.fillRect(p * 2, p, p * 3, p);
  ctx.fillStyle = "#222E28"; ctx.fillRect(p * 4, p * 2, p * 2, p);
  ctx.fillStyle = opts.hurt ? "#FF7A70" : "#4B8B6F"; ctx.fillRect(p, p * 4, p * 5, p * 5);
  ctx.fillStyle = "#67B491"; ctx.fillRect(p * 2, p * 5, p * 3, p * 2);
  ctx.fillStyle = "#2D4B3E"; ctx.fillRect(p, p * 9, p * 2, p * 3); ctx.fillRect(p * 4, p * 9, p * 2, p * 3);

  ctx.fillStyle = "#E8C964";
  if (opts.slash) {
    ctx.fillRect(p * 6, p * 5, p * 8, p * 2);
    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(p * 11, p * 1, p * 3, p * 9);
  } else {
    ctx.fillRect(p * 6, p * 1, p * 2, p * 7);
    ctx.fillStyle = "#8F5B16"; ctx.fillRect(p * 5, p * 7, p * 4, p);
  }
  ctx.restore();
}

function drawSlime(ctx, x, y, bounce, isHit) {
  const p = 3, dy = Math.round(Math.sin(bounce) * 2);
  ctx.fillStyle = "rgba(39,52,46,0.16)"; ctx.fillRect(x, y + p * 6, p * 8, p);
  ctx.fillStyle = isHit ? "#FFFFFF" : "#67B491";
  ctx.fillRect(x + p * 2, y + dy, p * 4, p); ctx.fillRect(x + p, y + p + dy, p * 6, p * 2);
  ctx.fillRect(x, y + p * 3 + dy, p * 8, p * 3 - dy);
  ctx.fillStyle = isHit ? "#FFE0DC" : "#A7E3C6"; ctx.fillRect(x + p * 2, y + p + dy, p * 2, p);
  ctx.fillStyle = "#222E28"; ctx.fillRect(x + p * 2, y + p * 3 + dy, p, p); ctx.fillRect(x + p * 5, y + p * 3 + dy, p, p);
}

function renderStage(now) {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const sky = ctx.createLinearGradient(0, 0, 0, 210);
  sky.addColorStop(0, "#E5F2E4"); sky.addColorStop(1, "#D2E7D4");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 464, 256);

  let sx = 0, sy = 0;
  if (state.anim.active && (state.anim.type === "heavy" || state.anim.type === "hurt")) {
    sx = (Math.random() - 0.5) * 6; sy = (Math.random() - 0.5) * 5;
  }
  ctx.save(); ctx.translate(sx, sy);

  ctx.fillStyle = "#C3DAC4";
  ctx.beginPath();
  ctx.moveTo(0, 210); ctx.lineTo(80, 140); ctx.lineTo(175, 210);
  ctx.moveTo(140, 210); ctx.lineTo(250, 124); ctx.lineTo(360, 210);
  ctx.fill();
  drawPixelCastle(ctx, 366, 126);

  const drift = Math.sin(now / 2600) * 6;
  drawCloud(ctx, 34 + drift, 52, 4); drawCloud(ctx, 200 - drift * 0.8, 38, 5); drawCloud(ctx, 325 + drift * 0.5, 62, 3.5);

  ctx.fillStyle = "#95B386"; ctx.fillRect(0, 210, 464, 46);
  ctx.fillStyle = "#769967"; ctx.fillRect(0, 210, 464, 5);
  for (let gx = 10; gx < 464; gx += 34) {
    ctx.fillStyle = "#85A376"; ctx.fillRect(gx, 224, 10, 4);
    ctx.fillStyle = "#6B8E5C"; ctx.fillRect(gx + 16, 238, 6, 4);
    if (gx % 68 === 10) {
      ctx.fillStyle = "#6A945B"; ctx.fillRect(gx, 206, 3, 4); ctx.fillRect(gx + 4, 207, 3, 3);
      ctx.fillStyle = "#F0C85B"; ctx.fillRect(gx + 2, 204, 3, 3);
    }
  }

  const idleBob = Math.sin(now / 360) > 0 ? 1 : 0;
  let heroX = 122, heroY = 174 + idleBob, enemyX = 308, enemyY = 192;
  let knightOpts = { slash: false, hurt: false, scaleX: 1, scaleY: 1 }, enemyHit = false;

  if (state.anim.active) {
    const t = state.anim.t, type = state.anim.type;
    if (type === "attack") {
      heroX = 122 + Math.sin(t * Math.PI) * 134;
      knightOpts.slash = t > 0.25 && t < 0.72; enemyHit = t > 0.35 && t < 0.72;
      enemyX = 308 + (enemyHit ? 10 : 0);
    } else if (type === "heavy") {
      heroX = 122 + Math.sin(t * Math.PI) * 124;
      knightOpts.slash = t > 0.2 && t < 0.75; enemyHit = t > 0.3 && t < 0.8;
      if (t > 0.3) {
        ctx.fillStyle = "rgba(214, 138, 84, 0.55)";
        const r = (t - 0.3) * 65; ctx.fillRect(enemyX + 10 - r, enemyY + 8 - r, r * 2, r * 2);
      }
    } else if (type === "shoot") {
      const px = heroX + 26 + t * 180;
      ctx.fillStyle = "#E8C964"; ctx.fillRect(px, heroY + 14, 18, 4);
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(px + 12, heroY + 13, 6, 6);
      enemyHit = t > 0.78;
    } else if (type === "block") {
      ctx.fillStyle = "rgba(119, 152, 185, 0.75)"; ctx.fillRect(heroX + 28, heroY - 4, 8, 42);
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(heroX + 30, heroY + 10, 4, 14);
    } else if (type === "jump") {
      heroX = 122; heroY = 174 - Math.sin(t * Math.PI) * 70;
      if (t < 0.14 || t > 0.86) { knightOpts.scaleX = 1.18; knightOpts.scaleY = 0.84; }
      else { knightOpts.scaleX = 0.92; knightOpts.scaleY = 1.1; }
      if (t < 0.35) {
        ctx.fillStyle = "rgba(255,254,248,0.8)";
        ctx.fillRect(heroX - 6 - t * 25, 204, 6, 6); ctx.fillRect(heroX + 22 + t * 25, 204, 6, 6);
      }
    } else if (type === "land") {
      heroX = 122; heroY = 174 + (t < 0.4 ? 5 : 0);
      knightOpts.scaleX = 1.24; knightOpts.scaleY = 0.78;
      ctx.fillStyle = "rgba(255,254,248,0.85)";
      ctx.fillRect(heroX - 10 - t * 24, 204, 8, 5); ctx.fillRect(heroX + 24 + t * 24, 204, 8, 5);
    } else if (type === "dash") {
      heroX = 122 + Math.sin(t * Math.PI) * 85;
      ctx.globalAlpha = 0.35; drawKnight(ctx, heroX - 24, heroY, {}); ctx.globalAlpha = 1;
    } else if (type === "magic") {
      const mx = heroX + 28 + t * 175;
      ctx.fillStyle = "#8E78B8"; ctx.fillRect(mx, heroY + 10, 16, 16);
      ctx.fillStyle = "#E5DDF5"; ctx.fillRect(mx + 4, heroY + 14, 8, 8);
      enemyHit = t > 0.75;
    } else if (type === "heal") {
      ctx.fillStyle = "#5CE5A5";
      ctx.fillRect(heroX + 8, heroY - 12 - t * 24, 4, 12); ctx.fillRect(heroX + 4, heroY - 8 - t * 24, 12, 4);
    } else if (type === "coin") {
      const cy = heroY - 14 - Math.sin(t * Math.PI) * 32;
      const cw = Math.max(4, Math.abs(Math.cos(t * Math.PI * 3)) * 12);
      ctx.fillStyle = "#E6B93D"; ctx.fillRect(heroX + 10 - cw / 2, cy, cw, 14);
      ctx.fillStyle = "#FFF7D6"; ctx.fillRect(heroX + 10 - cw / 4, cy + 3, cw / 2, 8);
    } else if (type === "hurt") {
      heroX = 122 - Math.sin(t * Math.PI) * 18; knightOpts.hurt = t < 0.65;
    } else if (type === "powerup") {
      ctx.fillStyle = "rgba(242, 211, 107, 0.45)"; ctx.fillRect(heroX - 4, heroY - 36, 32, 74);
    } else if (type === "footstep") {
      heroY = 174 + (Math.sin(t * Math.PI * 6) > 0 ? 0 : 1);
      if (Math.abs(Math.sin(t * Math.PI * 6)) > 0.7) {
        ctx.fillStyle = "rgba(119, 128, 120, 0.45)";
        ctx.fillRect(heroX - 6, 206, 5, 3);
        ctx.fillRect(heroX + 18, 206, 5, 3);
      }
    } else if (type === "death") {
      heroX = 122;
      heroY = 174 + Math.min(20, t * 26);
      knightOpts.hurt = t < 0.28;
      knightOpts.scaleY = Math.max(0.32, 1 - t * 0.6);
      knightOpts.scaleX = 1 + t * 0.3;
      ctx.globalAlpha = Math.max(0.15, 1 - t * 0.7);
    } else if (type === "kill") {
      enemyHit = t > 0.05 && t < 0.55;
      enemyX = 308 + Math.sin(t * Math.PI) * 10;
      if (t > 0.15) {
        const r = (t - 0.15) * 46;
        ctx.fillStyle = "rgba(214, 138, 84, 0.85)";
        ctx.fillRect(enemyX - r, enemyY - 8 - r / 2, 4, 4);
        ctx.fillRect(enemyX + r, enemyY - 14 - r / 2, 3, 3);
        ctx.fillRect(enemyX - r / 2, enemyY - 22 - r, 3, 3);
      }
    } else if (type === "ui") {
      const pulse = Math.sin(t * Math.PI);
      ctx.fillStyle = "rgba(75, 139, 111, " + (0.18 + 0.45 * pulse).toFixed(3) + ")";
      ctx.fillRect(206, 54, 52, 30);
      ctx.strokeStyle = "#2D3D35"; ctx.lineWidth = 2;
      ctx.strokeRect(206, 54, 52, 30);
      ctx.fillStyle = "#2D3D35";
      ctx.fillRect(218, 68, 28, 3);
    }

    if (state.anim.floatText) {
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = type === "heal" || type === "powerup" ? "#2E7D54" : "#C95248";
      ctx.fillText(state.anim.floatText, (type === "hurt" ? heroX : enemyX) + 4, enemyY - 14 - t * 22);
    }
  }

  drawKnight(ctx, heroX, heroY, knightOpts);
  const slimeGone = state.anim.active && state.anim.type === "kill" && state.anim.t > 0.62;
  if (!slimeGone) drawSlime(ctx, enemyX, enemyY, now / 280, enemyHit);
  ctx.restore();
  requestAnimationFrame(renderStage);
}

/* ==========================================================================
   7. 音频渲染 vs 纯重听分离（核心修复：重听绝不改变波形与音色！）
   ========================================================================== */
function triggerStageAnim(overrideAnimType = null) {
  const animType = overrideAnimType || state.selectedEventId;
  state.anim.active = true; state.anim.type = animType; state.anim.t = 0;

  if (["attack", "heavy", "shoot", "magic"].includes(animType)) {
    const dmg = animType === "heavy" ? 36 : 16;
    state.anim.floatText = `-${dmg}`;
    state.anim.enemyHp = state.anim.enemyHp <= dmg ? 100 : state.anim.enemyHp - dmg;
  } else if (animType === "heal") { state.anim.floatText = "+25 HP"; state.anim.enemyHp = 100; }
  else if (animType === "powerup") state.anim.floatText = "LEVEL UP!";
  else if (animType === "hurt") state.anim.floatText = "-12";
  else if (animType === "death") state.anim.floatText = "K.O.";
  else if (animType === "kill") { state.anim.floatText = "击杀 +1"; state.anim.enemyHp = 0; }
  else if (animType === "ui") state.anim.floatText = "OK";
  else state.anim.floatText = "";

  document.getElementById("hudHpBar").style.width = `${state.anim.enemyHp}%`;
  document.getElementById("hudHpText").textContent = `${state.anim.enemyHp}`;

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
  document.getElementById("scopeSeedText").textContent = `Seed #${state.seed}`;
  document.getElementById("agentStep3").textContent = `质检 Agent：峰值 ${peakDb}dBFS · Clipped: ${clipped} · ${kb}kB`;
}

// 重新合成并播放（仅在切换动作、换一条、调滑块或 AI 调音时调用）
function synthesizeAndPlay(customLog = null, overrideAnimType = null) {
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
  triggerStageAnim(overrideAnimType);
}

// ★ 纯重听当前声音：直接播放缓存 PCM，波形 100% 锁定不动！
function replayCurrentSound() {
  if (!state.currentAudio) return;
  playCachedPCM(state.currentAudio.samples);
  triggerStageAnim();
}

function rollNewSoundForEvent(eventId, isSameClick, options = {}) {
  const { ev } = findEvent(eventId);
  const bound = state.boundMap[eventId];
  state.selectedEventId = eventId;

  if (bound && !isSameClick) {
    // 切到一个已选用的动作：原样回放当时存下的那条，不重新随机
    state.baseParams = { ...bound.baseParams };
    state.mod = { ...bound.mod };
    state.seed = bound.seed;
    state.variantNum = 1;
  } else {
    // 重复点击当前动作，或点「换一条声音」，才生成新变体
    state.variantNum = isSameClick ? state.variantNum + 1 : 1;
    state.seed = Math.floor(1000 + Math.random() * 8999);
    state.baseParams = ev.genParams();
    state.mod = { pitch: 1.0, grit: 60, len: 1.0 };
  }

  document.getElementById("currentEventTitle").textContent = ev.label;
  document.getElementById("aiParseBanner").textContent = bound && !isSameClick
    ? `✦ 已恢复「${ev.label}」选用的那条：${ev.recipeDesc}`
    : `✦ 当前动作配方：${ev.recipeDesc}`;
  renderVibeChips(ev.vibes);
  syncSliders(); updateStatusPill(); renderEventTree();
  if (options.play !== false) synthesizeAndPlay();
}

/* ==========================================================================
   8. AI 导演语义解析器 (完整支持「重剑破甲」及各类中文听感描述)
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
    btn.onclick = () => applyAiIntent(word);
    let hoverTimer = null;
    btn.addEventListener("mouseenter", () => {
      hoverTimer = setTimeout(() => prefetchTune(word), 200);
    });
    btn.addEventListener("mouseleave", () => clearTimeout(hoverTimer));
    box.appendChild(btn);
  });
}

function flashAiBanner(text) {
  const banner = document.getElementById("aiParseBanner");
  banner.textContent = text;
  banner.classList.remove("flash");
  void banner.offsetWidth;
  banner.classList.add("flash");
  setTimeout(() => banner.classList.remove("flash"), 380);
}

/* 调音请求：缓存 + 竞态取消 + 悬停预取，让点击手感接近零延迟 */
const TUNE_CACHE_KEY = "gameso_tune_cache_v1";
const TUNE_CACHE_LIMIT = 80;
const tuneCache = new Map();
const prefetching = new Set();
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
  } catch (err) {
    /* 存档损坏就当没有缓存 */
  }
}

function saveTuneCache() {
  try {
    const entries = [...tuneCache.entries()].slice(-TUNE_CACHE_LIMIT);
    localStorage.setItem(TUNE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (err) {
    /* 配额满就只保留内存缓存 */
  }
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
    actions: EVENT_GROUPS.flatMap(group => group.events.map(ev => ({ id: ev.id, label: ev.label })))
  });
}

async function fetchTune(text) {
  if (!PAY_API_BASE) return null;
  if (tuneAbort) tuneAbort.abort(); // 新的一次点击顶掉旧的，避免请求排队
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

/* 鼠标停在标签上就开始问，点下去时多半已经有结果 */
async function prefetchTune(text) {
  if (!PAY_API_BASE || !text) return;
  const key = tuneKey(text);
  if (tuneCache.has(key) || prefetching.has(key)) return;
  prefetching.add(key);
  try {
    const res = await fetch(`${PAY_API_BASE}/api/tune`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: tunePayload(text)
    });
    if (!res.ok) return;
    const data = await res.json();
    if (isValidTune(data)) {
      tuneCache.set(key, data);
      saveTuneCache();
    }
  } catch (err) {
    /* 预取失败不影响任何交互 */
  } finally {
    prefetching.delete(key);
  }
}

const ACTION_KEYWORDS = [
  ["coin", ["金币", "硬币", "钱币", "拾取", "叮当"]],
  ["kill", ["击杀", "击败", "秒杀", "怪物死", "敌人消失"]],
  ["death", ["阵亡", "死亡", "倒下", "团灭"]],
  ["footstep", ["脚步", "跑步", "奔跑", "走路"]],
  ["ui", ["按钮", "确认音", "界面音", "菜单音", "点击音"]],
  ["heal", ["治疗", "回血", "圣光"]],
  ["powerup", ["升级", "开箱", "强化"]],
  ["jump", ["跳跃", "跳起", "二段跳"]],
  ["land", ["落地", "着地"]],
  ["dash", ["冲刺", "闪避"]],
  ["hurt", ["受伤", "受击", "被砍"]],
  ["magic", ["魔法", "奥术", "施法", "法术"]],
  ["block", ["格挡", "盾", "弹反", "招架"]],
  ["shoot", ["射击", "射箭", "箭矢", "远程"]],
  ["heavy", ["重击", "爆炸", "重剑", "破甲", "轰"]],
  ["attack", ["攻击", "挥砍", "刀锋"]]
];

function detectLocalAction(text) {
  const lower = String(text || "").toLowerCase();
  for (const [id, words] of ACTION_KEYWORDS) {
    if (words.some(word => lower.includes(word))) return id;
  }
  return null;
}

function switchActionForTuning(targetId) {
  if (!targetId || targetId === state.selectedEventId) return false;
  rollNewSoundForEvent(targetId, false, { play: false });
  return true;
}

function applyRemoteTune(text, remote) {
  document.getElementById("aiPromptInput").value = text;
  syncAiClear();
  const switched = switchActionForTuning(remote.action);
  state.mod = { pitch: remote.pitch, grit: remote.grit, len: remote.length };
  syncSliders();
  updateStatusPill();
  if (Array.isArray(remote.suggestions) && remote.suggestions.filter(Boolean).length) {
    renderVibeChips(remote.suggestions);
  }
  const targetLabel = findEvent(state.selectedEventId).ev.label;
  flashAiBanner(switched
    ? `✦ 已切到「${targetLabel}」并精调：${remote.reply || "三个滑块已按描述调整"}`
    : `✦ AI 精调「${text}」：${remote.reply || "三个滑块已按描述调整"}`);
  synthesizeAndPlay({
    step1: `策划 Agent：语义拆解「${text}」→ 声学特征矩阵`,
    step2: `合成 Agent：Pitch ${remote.pitch}x / Grit ${remote.grit}% / Len ${remote.length}x`
  }, null);
}

async function applyAiIntent(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;

  // 命中缓存直接落地，零等待
  const cached = tuneCache.get(tuneKey(text));
  if (cached) {
    applyRemoteTune(text, cached);
    return;
  }

  // 先用本地规则立刻出声，人手不会悬在半空等模型
  const localTarget = detectLocalAction(text);
  const switchedNow = switchActionForTuning(localTarget);
  if (switchedNow) {
    flashAiBanner(`✦ 已按描述切到「${findEvent(state.selectedEventId).ev.label}」，正在调音`);
  }
  applyAiIntentLocal(text);
  const seqAt = ++tuneSeq;
  flashAiBanner(`✦ 已按本地规则调好「${text}」，AI 正在精调…`);

  const remote = await fetchTune(text);
  if (!remote || seqAt !== tuneSeq) return; // 期间又点了别的，作废这次结果
  cacheTune(text, remote);
  applyRemoteTune(text, remote);
}

function applyAiIntentLocal(rawText) {
  const text = rawText.trim();
  if (!text) return;
  document.getElementById("aiPromptInput").value = text;
  syncAiClear();

  const t = text.toLowerCase();
  let parseSummary = "";
  let paramDetail = "";
  let animOverride = null;

  if (t.includes("重剑") || t.includes("破甲")) {
    // 专属演示调校：重剑破甲 = 低频厚重步进噪波 + 高通金属脆裂 + 强冲击包络 + 相位器
    state.baseParams = {
      wave: 3, baseFreq: 0.16, minFreq: 0.02,
      slide: -0.42, deltaSlide: -0.12,
      attack: 0, sustain: 0.16, punch: 0.88, decay: 0.36,
      duty: 0.35, dutySweep: -0.15,
      arpMod: 0.22, arpSpeed: 0.78, // 模拟盔甲金属碎裂瞬态
      vibDepth: 0.12, vibSpeed: 0.4,
      lpFilter: 0.72, hpFilter: 0.14,
      phaser: 0.28, phaserSweep: -0.18, repeat: 0
    };
    state.mod = { pitch: 0.65, grit: 95, len: 1.30 };
    parseSummary = `✦ 已解析「${text}」：低频重劈冲击 + 金属破甲瞬态碎裂`;
    paramDetail = `Pitch 0.65x / Grit 95% / Len 1.30x + 相位器`;
    animOverride = "heavy";
  } else if (t.includes("沉") || t.includes("重") || t.includes("炸")) {
    state.baseParams.lpFilter = 0.50;
    state.baseParams.punch = 0.82;
    state.mod = { pitch: 0.65, grit: 90, len: 1.35 };
    parseSummary = `✦ 已解析「${text}」：压低音高重心 + 加强低通厚重冲击`;
    paramDetail = `Pitch 0.65x / Grit 90% / Len 1.35x`;
    animOverride = "heavy";
  } else if (t.includes("脆") || t.includes("亮") || t.includes("金币")) {
    state.baseParams.wave = 0;
    state.baseParams.hpFilter = 0.24;
    state.baseParams.arpMod = 0.42;
    state.baseParams.arpSpeed = 0.66;
    state.mod = { pitch: 1.35, grit: 25, len: 0.90 };
    parseSummary = `✦ 已解析「${text}」：拉高泛音明度 + 二段清脆上行琶音`;
    paramDetail = `Pitch 1.35x / Grit 25% / 高通提亮`;
  } else if (t.includes("复古") || t.includes("8-bit") || t.includes("8bit") || t.includes("8")) {
    state.baseParams.wave = 0;
    state.baseParams.duty = 0.25;
    state.baseParams.lpFilter = 1.0;
    state.mod = { pitch: 1.05, grit: 45, len: 0.95 };
    parseSummary = `✦ 已解析「${text}」：切换纯正 25% 占空比 NES 复古方波`;
    paramDetail = `Square 25% Duty / Pitch 1.05x`;
  } else if (t.includes("短") || t.includes("利落") || t.includes("快")) {
    state.mod.len = 0.55;
    state.baseParams.decay = Math.min(state.baseParams.decay, 0.14);
    parseSummary = `✦ 已解析「${text}」：大幅收紧尾音衰减，保留瞬态爆发`;
    paramDetail = `Len 0.55x / 瞬态裁剪`;
  } else {
    state.baseParams.phaser = 0.22;
    state.mod.pitch = +(0.85 + Math.random() * 0.4).toFixed(2);
    state.mod.grit = Math.round(40 + Math.random() * 45);
    parseSummary = `✦ 已解析「${text}」：AI 语义映射到当前动作声学变体`;
    paramDetail = `Pitch ${state.mod.pitch}x / Grit ${state.mod.grit}%`;
  }

  state.seed = Math.floor(1000 + Math.random() * 8999);
  state.variantNum += 1;
  syncSliders();
  updateStatusPill();
  flashAiBanner(parseSummary);

  synthesizeAndPlay({
    step1: `策划 Agent：语义拆解「${text}」→ 声学特征矩阵`,
    step2: `合成 Agent：重构参数 (${paramDetail})`
  }, animOverride);
}

/* ==========================================================================
   9. UI 渲染与交互事件绑定
   ========================================================================== */
function renderEventTree() {
  const box = document.getElementById("eventTree");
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
      el.className = `event-item ${active ? "is-active" : ""} ${bound ? "is-bound" : ""}`;
      el.innerHTML = `<span class="ev-label">${ev.label}</span>
        <span class="ev-tail">${bound ? '<button type="button" class="event-unbind" title="已选用，点此取消">×</button>' : ''}</span>`;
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
  // 只有当前这条的种子与存档一致，才算「已选用」；换成新变体后提示重新选用
  const matchesSaved = Boolean(bound) && bound.seed === state.seed;
  const pill = document.getElementById("bindStatusBadge");
  pill.className = `status-pill ${matchesSaved ? "bound" : "draft"}`;
  pill.textContent = matchesSaved ? "已选用" : `试听变体 #${state.variantNum}`;

  const bindBtn = document.getElementById("bindEventBtn");
  if (bindBtn) {
    bindBtn.textContent = matchesSaved ? "✓ 已选用" : "✓ 选用当前音效";
    bindBtn.classList.toggle("is-bound", matchesSaved);
  }

  const unbindBtn = document.getElementById("unbindEventBtn");
  if (unbindBtn) unbindBtn.hidden = !bound;
}

function syncSliders() {
  document.getElementById("sliderPitch").value = state.mod.pitch;
  document.getElementById("valPitch").textContent = `${state.mod.pitch.toFixed(2)}x`;
  document.getElementById("sliderGrit").value = state.mod.grit;
  document.getElementById("valGrit").textContent = `${state.mod.grit}%`;
  document.getElementById("sliderLen").value = state.mod.len;
  document.getElementById("valLen").textContent = `${state.mod.len.toFixed(2)}x`;
}

// 3 个滑块联动（松手重算，保持同 Seed）
["Pitch", "Grit", "Len"].forEach(k => {
  const el = document.getElementById(`slider${k}`);
  el.oninput = () => {
    state.mod.pitch = Number(document.getElementById("sliderPitch").value);
    state.mod.grit = Number(document.getElementById("sliderGrit").value);
    state.mod.len = Number(document.getElementById("sliderLen").value);
    syncSliders();
  };
  el.onchange = () => synthesizeAndPlay();
});

// 输入框右侧清空按钮：有内容才显示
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

// AI 导演按钮与标签
document.getElementById("aiApplyBtn").onclick = () => {
  const input = document.getElementById("aiPromptInput");
  applyAiIntent(input.value.trim() || "重剑破甲");
};
document.getElementById("aiPromptInput").onkeydown = e => {
  if (e.key === "Enter") applyAiIntent(e.target.value.trim() || "重剑破甲");
};
renderVibeChips(findEvent(state.selectedEventId).ev.vibes);

// 点击 Seed 复制，方便回头复现同一条
document.getElementById("scopeSeedText").onclick = async () => {
  const text = String(state.seed);
  try {
    await navigator.clipboard.writeText(text);
    flashAiBanner(`✦ 已复制 Seed #${text}，粘回可复现同一条`);
  } catch (err) {
    flashAiBanner(`✦ 当前 Seed #${text}（浏览器未授权剪贴板，请手动记下）`);
  }
};

// 换一条 vs 原样重听（波形严格不变）
document.getElementById("rerollActionBtn").onclick = () => rollNewSoundForEvent(state.selectedEventId, true);
document.getElementById("stageWrapper").onclick = () => rollNewSoundForEvent(state.selectedEventId, true);
document.getElementById("replaySameBtn").onclick = replayCurrentSound;
document.getElementById("waveformCanvas").onclick = replayCurrentSound;

// 下载单条当前 WAV
document.getElementById("downloadSingleWavBtn").onclick = () => {
  if (!state.currentAudio) return;
  const { rate, bit, gainDb } = state.exportSpec;
  const blob = encodeCustomWAV(state.currentAudio.samples, rate, bit, gainDb);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `gameso_${state.selectedEventId}_${rate/1000}k_${bit}bit.wav`; a.click();
  URL.revokeObjectURL(url);
};

// 取消选用当前这条 / 清空全部（清空需点两次，避免误触）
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

// 锁定当前动作入导出包
document.getElementById("bindEventBtn").onclick = () => {
  state.boundMap[state.selectedEventId] = { baseParams: { ...state.baseParams }, mod: { ...state.mod }, seed: state.seed };
  saveBoundMap();
  updateExportButtonLabel(); updateStatusPill(); renderEventTree();
  replayCurrentSound();
};

// AI 一键配齐 6 个高频动作
document.getElementById("batchAgentBtn").onclick = () => {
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

// 导出弹窗
/* 包内容清单图标：18×18 像素语法，与 assets/icons/ui 里的一致 */
const ICON_FOLDER = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="4" width="7" height="2" fill="#4B8B6F"/><rect x="1" y="6" width="16" height="10" fill="#4B8B6F"/><rect x="2" y="7" width="14" height="8" fill="#E2F1E8"/></svg>';
const ICON_FILE = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="1" width="12" height="16" fill="#4B8B6F"/><rect x="4" y="2" width="10" height="14" fill="#FCFBF7"/><rect x="6" y="5" width="6" height="1" fill="#7C8780"/><rect x="6" y="8" width="6" height="1" fill="#7C8780"/><rect x="6" y="11" width="4" height="1" fill="#7C8780"/></svg>';
const ICON_CHIP = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="2" width="14" height="14" fill="#4B8B6F"/><rect x="3" y="3" width="12" height="12" fill="#FCFBF7"/><rect x="5" y="6" width="2" height="6" fill="#4B8B6F"/><rect x="8" y="5" width="2" height="8" fill="#32644E"/><rect x="11" y="6" width="2" height="6" fill="#4B8B6F"/></svg>';
const ICON_SHIELD = '<svg width="18" height="18" viewBox="0 0 18 18" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="14" height="9" fill="#4B8B6F"/><rect x="4" y="10" width="10" height="3" fill="#4B8B6F"/><rect x="6" y="13" width="6" height="2" fill="#32644E"/><rect x="8" y="15" width="2" height="2" fill="#32644E"/></svg>';

function refreshExportPreview() {
  const keys = Object.keys(state.boundMap);
  const count = keys.length || 1;
  const { rate, bit, gainDb } = state.exportSpec;
  const avgDur = state.currentAudio ? state.currentAudio.duration : 0.25;
  const estTotalKb = ((44 + avgDur * rate * (bit / 8)) * count / 1024).toFixed(1);

  document.getElementById("estTotalKb").textContent = `${estTotalKb} kB (${count} 个 WAV)`;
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

/* ==========================================================================
   10. 真实导出：JSZip 打包 + 爱猹收权益校验
   ========================================================================== */
const PAY_API_BASE = window.GAMESO_PAY_API
  || ((location.protocol === "http:" || location.protocol === "https:") ? location.origin : "http://127.0.0.1:8787");

let payPollTimer = null;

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
  /* 进入支付态时收起代码预览与底部支付按钮，避免两处同时抢注意力 */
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
    "  每条音效由 mapping.json 里的 params + mod + seed 决定，同一组参数在 Gameso 里重跑得到同一条波形。",
    ""
  ].join("\n");
}

function buildLicense() {
  return [
    "Gameso 游声 音效包授权说明",
    "======================",
    "",
    "本包内 WAV 由 Gameso 程序化合成引擎在本地生成，合成内核基于 jsfxr（UNLICENSE，等同公有领域）。",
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
      seed: item.recipe.seed,
      params: item.recipe.baseParams,
      mod: item.recipe.mod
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
  } catch (err) { /* 隐私模式忽略 */ }
}

const FREE_EXPORT_MAX = 5; // 1 到 5 条直接免费导出，6 条及以上走 9.9 打包

function exportCount() {
  const keys = Object.keys(state.boundMap);
  return keys.length || 1;
}

function exportNeedsPayment() {
  return exportCount() > FREE_EXPORT_MAX;
}

async function downloadPack(isFree = false) {
  if (!isFree) setLicensed(true); // 走到这里说明权益已 granted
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
    setPayStatus(`已生成 ZIP（${count} 条音效 / ${(blob.size / 1024).toFixed(0)} kB），下载已开始。`);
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
  const btn = document.getElementById("payAndDownloadBtn");

  // 免费额度内直接打包，不问权益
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
    btn.textContent = "支付宝支付 ¥9.9 · 解锁工程化打包";
  }
}

// 开发用：地址带 ?dev=1 时出现，换一个测试用户重新走购买流程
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

document.getElementById("recheckBtn").onclick = () => recheckEntitlement(false);
document.getElementById("openExportBtn").onclick = () => {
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

// 初始化
state.baseParams = findEvent("attack").ev.genParams();
state.currentAudio = synthesizeJSFXR(state.baseParams, state.mod, state.seed);
computeCachedWaveformBars(state.currentAudio.samples);
loadTuneCache();
loadBoundMap();
updateExportButtonLabel();
updateStatusPill();
renderEventTree();
syncSliders();
updateTelemetryUI();
drawOscilloscope(0);
requestAnimationFrame(renderStage);
