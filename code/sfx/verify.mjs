/**
 * 自动验收：这是"音效侧可以全自动验收"的具体实现
 *
 * 判据全部来自 spec 的 verify 字段，界面上的读数也应该走这里，
 * 不在界面里另写一份实现，否则两边会慢慢不一致。
 */

export function verify(samples, sampleRate, rule = {}, extras = {}) {
  const n = samples.length;
  const metrics = {
    durationMs: +((n / sampleRate) * 1000).toFixed(1),
    sampleRate,
    peakDbfs: 0,
    rmsDbfs: 0,
    clippedSamples: 0,
    dcOffset: 0,
    headSilenceMs: 0
  };

  let peak = 0;
  let sum = 0;
  let sumSq = 0;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += v;
    sumSq += v * v;
  }

  metrics.peakDbfs = +(20 * Math.log10(peak || 1e-9)).toFixed(2);
  metrics.rmsDbfs = +(10 * Math.log10((sumSq / (n || 1)) || 1e-12)).toFixed(2);
  metrics.clippedSamples = clipped;
  metrics.dcOffset = +(Math.abs(sum / (n || 1))).toFixed(5);

  // 开头静音：从头往后数，到第一个超过 -60dBFS 的采样
  const threshold = 0.001;
  let first = 0;
  while (first < n && Math.abs(samples[first]) < threshold) first++;
  metrics.headSilenceMs = +((first / sampleRate) * 1000).toFixed(2);

  const fails = [];

  if (rule.duration_ms) {
    const [lo, hi] = rule.duration_ms;
    if (metrics.durationMs < lo || metrics.durationMs > hi) {
      fails.push(`时长 ${metrics.durationMs}ms 不在 ${lo} 到 ${hi}ms`);
    }
  }

  if (rule.peak_dbfs) {
    const [lo, hi] = rule.peak_dbfs;
    if (metrics.peakDbfs < lo || metrics.peakDbfs > hi) {
      fails.push(`峰值 ${metrics.peakDbfs}dBFS 不在 ${lo} 到 ${hi}dBFS`);
    }
  }

  if (rule.clipped_samples != null && metrics.clippedSamples > rule.clipped_samples) {
    fails.push(`削波 ${metrics.clippedSamples} 个采样，上限 ${rule.clipped_samples}`);
  }

  if (rule.dc_offset_max != null && metrics.dcOffset > rule.dc_offset_max) {
    fails.push(`直流偏移 ${metrics.dcOffset}，上限 ${rule.dc_offset_max}`);
  }

  if (rule.head_silence_ms_max != null && metrics.headSilenceMs > rule.head_silence_ms_max) {
    fails.push(`开头静音 ${metrics.headSilenceMs}ms，上限 ${rule.head_silence_ms_max}ms`);
  }

  if (rule.rms_dbfs_min != null && metrics.rmsDbfs < rule.rms_dbfs_min) {
    fails.push(`整体响度 ${metrics.rmsDbfs}dBFS 过低，下限 ${rule.rms_dbfs_min}`);
  }

  // 重音检查：按时间窗算 RMS，不用峰值。
  // 峰值会被噪声段的尖刺骗过去，感知响度看的是能量。
  if (Array.isArray(rule.accent_windows) && rule.accent_windows.length >= 2) {
    const winRms = ([a, b]) => {
      const i0 = Math.round(a * sampleRate);
      const i1 = Math.min(Math.round(b * sampleRate), n);
      let sq = 0;
      for (let i = i0; i < i1; i++) sq += samples[i] * samples[i];
      return 10 * Math.log10((sq / Math.max(1, i1 - i0)) || 1e-12);
    };
    const rmsW = rule.accent_windows.map(winRms);
    metrics.accentRms = rmsW.map(v => +v.toFixed(1));

    const last = rmsW[rmsW.length - 1];
    const othersMax = Math.max(...rmsW.slice(0, -1));
    if (last < othersMax) {
      fails.push(`重音没落在最后一段：末段 ${last.toFixed(1)}dB，低于前段最高的 ${othersMax.toFixed(1)}dB`);
    }
    const tol = rule.accent_tolerance_db ?? 6;
    for (let i = 1; i < rmsW.length - 1; i++) {
      if (rmsW[i] > rmsW[i - 1] + tol) {
        fails.push(`第 ${i + 1} 段响度过早超过第 ${i} 段，重音被提前透支`);
      }
    }
  }

  // 节拍网格：所有段的起始时间必须落在拍点上
  // BGM 是 120 BPM，音效按自由时间排，进游戏踩点会错位，这个错位到后期才发现很贵
  if (extras.grid && Array.isArray(extras.segments)) {
    const { bpm, division } = extras.grid;
    const beatMs = 60000 / bpm;
    // division 是"每拍切成几格"，不是几分音符。
    // 120 BPM 一拍 500ms，切 4 格就是每格 125ms。
    const gridMs = beatMs / division;
    metrics.gridMs = +gridMs.toFixed(2);

    const offGrid = extras.segments.filter(s => {
      const ms = s.t * 1000;
      const nearest = Math.round(ms / gridMs) * gridMs;
      return Math.abs(ms - nearest) > 1;
    });

    if (offGrid.length) {
      const list = offGrid.map(s => `${s.t.toFixed(3)}s`).join('、');
      fails.push(`有 ${offGrid.length} 段没对齐 ${gridMs.toFixed(1)}ms 的拍点网格：${list}`);
    }
  }

  return { ok: fails.length === 0, fails, metrics };
}

/** 人话版结论，给客户看的那一层 */
export function humanize(result) {
  if (result.ok) {
    return `通过。时长 ${result.metrics.durationMs}ms，峰值 ${result.metrics.peakDbfs}dBFS，无削波，可以直接用。`;
  }
  const map = {
    '时长': '长度不对，游戏里会跟动作对不上',
    '峰值': '音量不对，进引擎后要么听不见要么破音',
    '削波': '有破音，必须重做',
    '直流偏移': '波形偏心，加压缩器会乱动',
    '开头静音': '开头有空白，触发时会觉得慢半拍',
    '整体响度': '整体太轻，混在别的音效里会被淹没',
    '重音': '最后一下不够重，玩家听不出这是收尾一击',
    '拍点': '有段落没踩在拍子上，进游戏会跟音乐错开'
  };
  const human = result.fails.map(f => {
    const hit = Object.keys(map).find(k => f.startsWith(k));
    return hit ? `${map[hit]}（${f}）` : f;
  });
  return '打回。' + human.join('；');
}
