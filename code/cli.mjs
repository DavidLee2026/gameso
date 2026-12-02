#!/usr/bin/env node
/**
 * 音效命令行：JSON 进，wav 出，验收结论出来
 *
 * 用法：
 *   node cli.mjs examples/sfx-01-three-hit.json
 *   node cli.mjs examples/sfx-01-three-hit.json --out out --json
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, basename, resolve } from 'node:path';

import { render } from './sfx/render.mjs';
import { verify, humanize } from './sfx/verify.mjs';
import { encodeWav } from './sfx/wav.mjs';

const args = process.argv.slice(2);
const specPath = args.find(a => !a.startsWith('--'));
const getFlag = name => args.includes(name);

if (!specPath) {
  console.error('用法: node cli.mjs <spec.json> [--out 目录] [--json]');
  process.exit(1);
}

const outIndex = args.indexOf('--out');
const outDir = outIndex > -1 ? args[outIndex + 1] : join(dirname(resolve(specPath)), '..', 'out');

const spec = JSON.parse(readFileSync(resolve(specPath), 'utf8'));

if (!Array.isArray(spec.segments) || spec.segments.length === 0) {
  console.error('spec 里没有 segments');
  process.exit(1);
}

console.log(`\n渲染 ${spec.name ?? spec.id}`);
console.log('─'.repeat(56));

const t0 = performance.now();
const { samples, sampleRate, segments } = render(spec);
const renderMs = (performance.now() - t0).toFixed(1);

for (const s of segments) {
  console.log(`  段 ${s.t.toFixed(2)}s  ${s.name.padEnd(9)} ${String(s.ms).padStart(6)}ms  峰值 ${String(s.peakDbfs).padStart(6)}dBFS`);
}

const result = verify(samples, sampleRate, spec.verify ?? {}, {
  segmentPeaks: segments,
  segments,
  grid: spec.bpm_grid ? { bpm: spec.bpm_grid, division: spec.grid_division ?? 4 } : null
});

console.log('─'.repeat(56));
console.log(`  渲染耗时   ${renderMs}ms（毫秒级，这就是本地合成的优势）`);
console.log(`  总时长     ${result.metrics.durationMs}ms`);
console.log(`  采样率     ${result.metrics.sampleRate}Hz`);
console.log(`  峰值       ${result.metrics.peakDbfs}dBFS`);
console.log(`  整体响度   ${result.metrics.rmsDbfs}dBFS`);
console.log(`  削波采样   ${result.metrics.clippedSamples}`);
console.log(`  直流偏移   ${result.metrics.dcOffset}`);
console.log(`  开头静音   ${result.metrics.headSilenceMs}ms`);
if (result.metrics.accentRms) {
  console.log(`  重音分布   ${result.metrics.accentRms.join(' / ')} dBFS（依次为各击的 RMS）`);
}
if (result.metrics.gridMs) {
  console.log(`  拍点网格   ${result.metrics.gridMs}ms（${spec.bpm_grid} BPM，每拍切 ${spec.grid_division ?? 4} 格）`);
}
console.log('─'.repeat(56));

if (result.ok) {
  console.log(`  ✓ 验收通过`);
} else {
  console.log(`  ✗ 验收打回`);
  for (const f of result.fails) console.log(`    · ${f}`);
}
console.log(`  ${humanize(result)}\n`);

// 通过才落盘。坏文件不允许进交付包。
if (!result.ok && !getFlag('--force')) {
  console.error('验收未通过，未写出文件。加 --force 可强制写出。');
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });

const wavName = `${spec.id}.wav`;
const jsonName = `${spec.id}.json`;
const wavPath = join(outDir, wavName);
const jsonPath = join(outDir, jsonName);

writeFileSync(wavPath, encodeWav(samples, sampleRate, spec.channels ?? 1));
writeFileSync(jsonPath, JSON.stringify({
  ...spec,
  rendered: {
    duration_ms: result.metrics.durationMs,
    peak_dbfs: result.metrics.peakDbfs,
    rms_dbfs: result.metrics.rmsDbfs,
    clipped_samples: result.metrics.clippedSamples,
    dc_offset: result.metrics.dcOffset,
    head_silence_ms: result.metrics.headSilenceMs,
    verified: result.ok,
    render_ms: +renderMs
  }
}, null, 2));

const bytes = readFileSync(wavPath).length;
console.log(`  已写出 ${basename(wavPath)}  ${(bytes / 1024).toFixed(1)}KB`);
console.log(`  已写出 ${basename(jsonPath)}  参数与验收结果已存档\n`);

if (getFlag('--json')) {
  console.log(JSON.stringify(result, null, 2));
}
