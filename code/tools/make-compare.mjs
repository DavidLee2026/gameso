#!/usr/bin/env node
/**
 * 三档对比：把轻/标准/重三个版本拼成一条文件，中间留 0.6 秒静音。
 *
 * 为什么拼成一条：听感只能靠对比。分开播三个文件，人耳会忘记上一个。
 * 拼在一起，四处间隔恒定，判断才准。
 *
 * 用法：node tools/make-compare.mjs
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { render, normalizeTo, removeDC, fadeEdges } from '../sfx/render.mjs';
import { verify } from '../sfx/verify.mjs';
import { encodeWav } from '../sfx/wav.mjs';

const SR = 44100;
const GAP_SEC = 0.6;
const VARIANTS = [
  { key: 'light', label: '轻' },
  { key: 'standard', label: '标准' },
  { key: 'heavy', label: '重' }
];

const outs = [];
for (const v of VARIANTS) {
  const spec = JSON.parse(readFileSync(`examples/compare-${v.key}.json`, 'utf8'));
  const { samples, sampleRate, segments } = render(spec);
  const result = verify(samples, sampleRate, spec.verify ?? {}, {
    segmentPeaks: segments,
    segments,
    grid: spec.bpm_grid ? { bpm: spec.bpm_grid, division: spec.grid_division ?? 4 } : null
  });
  console.log(`${v.label.padEnd(3)} ${result.ok ? '✓' : '✗'} 峰值 ${result.metrics.peakDbfs}dBFS  重音 ${(result.metrics.accentRms || []).join(' / ')}`);
  outs.push({ ...v, samples, result });
}

// 每档先归一到同一峰值，再拼接，保证三档之间只差重音形状、不差整体音量
const gap = Math.round(SR * GAP_SEC);
const total = outs.reduce((n, o) => n + o.samples.length + gap, 0);
const mixed = new Float32Array(total);
let cursor = 0;
for (const o of outs) {
  normalizeTo(o.samples, -3);
  mixed.set(o.samples, cursor);
  cursor += o.samples.length + gap;
}

removeDC(mixed);
fadeEdges(mixed, SR, 0.001);
normalizeTo(mixed, -3);

mkdirSync('out', { recursive: true });
const path = join('out', 'compare_three_hit.wav');
writeFileSync(path, encodeWav(mixed, SR, 1));

const sec = (mixed.length / SR).toFixed(2);
console.log(`\n已写出 ${path}  总长 ${sec} 秒（轻、静、标准、静、重）`);
