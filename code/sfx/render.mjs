/**
 * 渲染：把 spec 的多个段按时间轴混成一个 Float32Array
 *
 * 两个关键决定：
 * 1. 不用 Web Audio。jsfxr 直接给归一化浮点采样，混音就是按偏移量相加，
 *    Node 和浏览器跑同一份代码，零依赖。
 * 2. 渲染前替换 Math.random 为可播种的伪随机。jsfxr 的噪声波形内部调
 *    Math.random，不播种的话"同参数同波形"这个承诺就是假的。
 */

import { sfxr } from 'jsfxr';
import { toJsfxrParams } from './params.mjs';

/** mulberry32，够用且短 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 在固定种子下执行 fn，保证噪声段也可复现 */
function withSeed(seed, fn) {
  const original = Math.random;
  Math.random = mulberry32(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

/** 单个段落渲染成浮点采样 */
export function renderSegment(seg, seed) {
  const params = toJsfxrParams(seg);
  const wave = withSeed(seed, () => sfxr.toWave(params));
  const samples = wave.buffer || [];
  const gain = seg.gain ?? 0.8;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * gain;
  return out;
}

/**
 * 整个事件渲染
 * @param {object} spec  含 segments、sample_rate、target_peak_dbfs、seed
 * @returns {{samples: Float32Array, sampleRate: number, segments: object[]}}
 */
export function render(spec) {
  const sr = spec.sample_rate ?? 44100;
  const seedBase = spec.seed ?? 20261129;
  const tailSamples = Math.round(sr * 0.02);

  // 先全部渲染，才知道总长
  const rendered = spec.segments.map((seg, idx) => {
    const samples = renderSegment(seg, seedBase + idx * 7919);
    const offset = Math.round((seg.t ?? 0) * sr);
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
    }
    return {
      seg,
      samples,
      offset,
      end: offset + samples.length,
      peakDbfs: +(20 * Math.log10(peak || 1e-9)).toFixed(2)
    };
  });

  const total = Math.max(...rendered.map(r => r.end)) + tailSamples;
  const out = new Float32Array(total);

  for (const { samples, offset } of rendered) {
    for (let i = 0; i < samples.length; i++) {
      const j = offset + i;
      if (j < total) out[j] += samples[i];
    }
  }

  removeDC(out);
  fadeEdges(out, sr, 0.001);
  normalizeTo(out, spec.target_peak_dbfs ?? -3);

  return {
    samples: out,
    sampleRate: sr,
    segments: rendered.map(r => ({
      t: r.seg.t ?? 0,
      name: r.seg.wave,
      samples: r.samples.length,
      ms: +((r.samples.length / sr) * 1000).toFixed(1),
      peakDbfs: r.peakDbfs
    }))
  };
}

/**
 * 去直流。
 * 噪声段和强冲击段容易留下直流偏移，偏移本身听不出来，
 * 但会让后面接的压缩器、限幅器乱动。第一次跑验收就是因为这个被打回的。
 */
export function removeDC(arr) {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  const mean = sum / (arr.length || 1);
  if (Math.abs(mean) < 1e-9) return arr;
  for (let i = 0; i < arr.length; i++) arr[i] -= mean;
  return arr;
}

/**
 * 首尾各加一小段淡入淡出，消掉波形起止处的跳变声（咔哒）。
 * 1 毫秒，正常人听不出来，但能去掉爆音。
 */
export function fadeEdges(arr, sampleRate, ms = 1) {
  const n = Math.min(Math.floor((sampleRate * ms) / 1000), Math.floor(arr.length / 2));
  if (n <= 0) return arr;
  for (let i = 0; i < n; i++) {
    const g = i / n;
    arr[i] *= g;
    arr[arr.length - 1 - i] *= g;
  }
  return arr;
}

/** 峰值归一到目标 dBFS */
export function normalizeTo(arr, targetDbfs) {
  let peak = 0;
  for (let i = 0; i < arr.length; i++) {
    const a = Math.abs(arr[i]);
    if (a > peak) peak = a;
  }
  if (peak === 0) return arr;
  const target = Math.pow(10, targetDbfs / 20);
  const mult = target / peak;
  for (let i = 0; i < arr.length; i++) arr[i] *= mult;
  return arr;
}
