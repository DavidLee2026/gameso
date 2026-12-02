#!/usr/bin/env node
/**
 * 关卡描述 → spec
 *
 * 把一句人话（“第二关是个矿洞，挺压抑的”）拆成可验收的 spec JSON。
 * 这是产品里那道“翻译”工序的最小实现。
 *
 * 用法：
 *   node specgen.mjs "第二关是个矿洞，挺压抑的"
 *   node specgen.mjs "怪的三段斩，唰唰三下，最后一下最重" --type sfx
 *   node specgen.mjs "海边小镇，安静一点" --out ../specs
 *
 * 两档实现，先跑规则，模型后接：
 *   规则档（默认）：关键词映射，确定性，零成本，同一句话永远同一个结果
 *   模型档（--llm）  ：调 LLM 出 spec，再用规则档做兜底与校验
 *
 * 规则档写在模型前面，这是故意的：格式先跑通，模型换进来只是填空。
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/* ---------------- 词表 ---------------- */

// 场景 → 预设骨架
const SCENES = {
  cave: {
    keys: ['矿洞', '洞穴', '山洞', '地下', '矿井', '地牢'],
    id: 'cave', 器乐: ['低音弦乐铺底', '稀疏钢琴单音', '远处水滴声', '极轻的混响尾巴'],
    分层: { 探索: ['pad', 'piano', 'other'], 战斗: ['pad', 'piano', 'drums', 'bass', 'other'], 剧情: ['piano'] }
  },
  forest: {
    keys: ['森林', '树林', '丛林', '林子'],
    id: 'forest', 器乐: ['木管', '拨弦', '风吹树叶', '远处的鸟'],
    分层: { 探索: ['pad', 'piano', 'other'], 战斗: ['drums', 'bass', 'pad', 'other'], 剧情: ['piano'] }
  },
  town: {
    keys: ['小镇', '村子', '村庄', '城镇', '集市', '酒馆'],
    id: 'town', 器乐: ['手风琴或曼陀林', '轻拨弦', '人群远景', '木质敲击'],
    分层: { 白天: ['pad', 'piano', 'other'], 夜晚: ['piano', 'pad'], 剧情: ['piano'] }
  },
  water: {
    keys: ['海', '水', '湖', '河边', '码头', '海边'],
    id: 'water', 器乐: ['宽混响 pad', '低频涌动', '水声', '远处的钟'],
    分层: { 探索: ['pad', 'other'], 战斗: ['drums', 'bass', 'pad'], 剧情: ['pad'] }
  },
  battle: {
    keys: ['战斗', '打斗', '交战', '小怪'],
    id: 'battle', 器乐: ['固定节奏型打击', '低音合成', '高频弦乐颤音', '偶发金属撞击'],
    分层: { 常规: ['drums', 'bass', 'pad', 'lead'], 激烈: ['drums', 'bass', 'lead'] }
  },
  boss: {
    keys: ['boss', 'BOSS', 'Boss', '首领', '魔王'],
    id: 'boss', 器乐: ['低音铜管加合成低音', '固定 4/4 打击', '高频弦乐颤音', '金属撞击'],
    分层: { 常规: ['drums', 'bass', 'pad', 'lead'], 狂暴: ['drums', 'bass', 'lead'], 濒死: ['drums', 'bass'] }
  },
  menu: {
    keys: ['菜单', '主界面', '标题', '开始界面'],
    id: 'menu', 器乐: ['温暖合成 pad', '钢琴分解和弦', '极轻弦乐长音'],
    分层: { 主菜单: ['pad', 'piano'], 设置页: ['pad'], 图鉴: ['pad', 'piano'] }
  },
  space: {
    keys: ['太空', '宇宙', '星际', '飞船', '空间站'],
    id: 'space', 器乐: ['长音 pad', '低频脉冲', '细碎高频粒子', '空旷混响'],
    分层: { 探索: ['pad', 'other'], 战斗: ['drums', 'bass', 'pad'], 剧情: ['pad'] }
  }
};

// 情绪 → 音乐参数
const MOODS = {
  压抑: { keys: ['压抑', '闷', '沉重', '喘不过气'], 情绪: ['幽闭', '压抑', '缓慢推进'],
    bpm: [60, 70], 禁用: ['人声', '军鼓', '强记忆点主旋律'], 时长: 120,
    人话: '不是吓人，是越走越深、不想往回走的那种闷' },
  紧张: { keys: ['紧张', '紧迫', '急', '危险'], 情绪: ['紧绷', '向前推', '不安'],
    bpm: [100, 120], 禁用: ['人声', '长时间静音'], 时长: 120,
    人话: '心跳快一点，但不能乱，玩家要能跟着节奏判断' },
  欢快: { keys: ['欢快', '轻松', '活泼', '开心'], 情绪: ['轻快', '明亮', '有弹性'],
    bpm: [110, 130], 禁用: ['低频轰鸣', '长段无变化'], 时长: 120,
    人话: '走路想跟着晃，但不能吵到听不清音效' },
  孤独: { keys: ['孤独', '空旷', '一个人', '寂'], 情绪: ['开阔', '稀疏', '带一点冷'],
    bpm: [55, 70], 禁用: ['鼓组', '密集织体'], 时长: 120,
    人话: '像站在很大的地方，声音散得开' },
  神秘: { keys: ['神秘', '诡异', '未知', '古老'], 情绪: ['悬而未决', '半遮', '不舒适'],
    bpm: [65, 85], 禁用: ['明确的调性终止', '人声'], 时长: 120,
    人话: '好像有什么东西没露面，别把话说满' },
  史诗: { keys: ['史诗', '宏大', '壮阔', '决战'], 情绪: ['开阔', '有分量', '往前'],
    bpm: [80, 100], 禁用: ['细碎的装饰音'], 时长: 120,
    人话: '要有体量感，但不是一直吼' },
  温柔: { keys: ['温柔', '安静', '安静一点', '宁静', '治愈'], 情绪: ['柔软', '慢', '不抢戏'],
    bpm: [60, 75], 禁用: ['鼓组', '强低频'], 时长: 120,
    人话: '在旁边待着，不打扰' },
  恐怖: { keys: ['恐怖', '吓人', '惊悚'], 情绪: ['不安', '尖锐', '压迫'],
    bpm: [50, 75], 禁用: ['旋律性强的主题', '人声'], 时长: 120,
    人话: '让玩家想快点离开这个地方' }
};

const DEFAULT_MOOD = '压抑';

// 音效原型
const SFX_ARCH = {
  hit: {
    keys: ['斩', '击', '砍', '打', '命中', '攻击', '劈'],
    segments: [
      { t: 0, wave: 'sawtooth', freq_start: 880, freq_end: 440, freq_ramp: -0.35, attack: 0.001, sustain: 0.02, decay: 0.09, punch: 0.2, lowpass: 4000, gain: 0.7 },
      { t: 0.125, wave: 'square', freq_start: 1200, freq_end: 900, freq_ramp: -0.2, attack: 0.001, sustain: 0.01, decay: 0.07, punch: 0.4, lowpass: 6000, gain: 0.8 },
      { t: 0.25, wave: 'noise', attack: 0.002, sustain: 0.02, decay: 0.28, punch: 0.6, lowpass: 900, highpass: 60, gain: 0.9 },
      { t: 0.25, wave: 'sine', freq_start: 90, freq_end: 60, freq_ramp: -0.15, attack: 0.002, sustain: 0.03, decay: 0.24, punch: 0.8, lowpass: 600, gain: 0.6 }
    ]
  },
  jump: {
    keys: ['跳', '跃', '起跳'],
    segments: [{ t: 0, wave: 'square', freq_start: 300, freq_end: 700, freq_ramp: 0.5, attack: 0.001, sustain: 0.02, decay: 0.12, punch: 0.2, lowpass: 6000, gain: 0.8 }]
  },
  pickup: {
    keys: ['捡', '拾取', '金币', '拿', '获得'],
    segments: [
      { t: 0, wave: 'square', freq_start: 988, attack: 0.001, sustain: 0.01, decay: 0.06, punch: 0, lowpass: 8000, gain: 0.7 },
      { t: 0.07, wave: 'square', freq_start: 1319, attack: 0.001, sustain: 0.01, decay: 0.1, punch: 0, lowpass: 8000, gain: 0.7 }
    ]
  },
  spell: {
    keys: ['施法', '魔法', '法术', '技能', '蓄力'],
    segments: [{ t: 0, wave: 'sawtooth', freq_start: 300, freq_end: 1800, freq_ramp: 0.6, attack: 0.005, sustain: 0.15, decay: 0.3, punch: 0.1, lowpass: 7000, gain: 0.75 }]
  },
  explosion: {
    keys: ['爆炸', '炸', '轰鸣', '重击'],
    segments: [
      { t: 0, wave: 'noise', attack: 0.002, sustain: 0.03, decay: 0.35, punch: 0.7, lowpass: 1200, gain: 0.9 },
      { t: 0, wave: 'sine', freq_start: 80, freq_end: 50, freq_ramp: -0.2, attack: 0.002, sustain: 0.04, decay: 0.3, punch: 0.8, lowpass: 500, gain: 0.7 }
    ]
  },
  ui: {
    keys: ['点击', '按钮', '界面', 'ui', 'UI', '确认', '选择'],
    segments: [{ t: 0, wave: 'square', freq_start: 1200, attack: 0.001, sustain: 0.005, decay: 0.03, punch: 0, lowpass: 9000, gain: 0.6 }]
  }
};

const MODIFIERS = [
  { keys: ['轻', '小'], apply: s => { s.decay *= 0.7; s.gain *= 0.85; }, note: '轻' },
  { keys: ['重', '大', '狠'], apply: s => { s.decay *= 1.35; s.gain *= 1.1; s.punch = Math.min(1, (s.punch || 0) + 0.2); }, note: '重' },
  { keys: ['快', '短'], apply: s => { s.decay *= 0.6; }, note: '短' },
  { keys: ['慢', '长'], apply: s => { s.decay *= 1.6; }, note: '长' }
];

/* ---------------- 工具 ---------------- */

const hits = (text, keys) => keys.filter(k => text.includes(k));

function pick(list, text) {
  for (const [name, cfg] of Object.entries(list)) {
    if (hits(text, cfg.keys).length) return [name, cfg, hits(text, cfg.keys)];
  }
  return [null, null, []];
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------------- BGM ---------------- */

function buildBgm(text) {
  const [sceneName, scene, sceneWords] = pick(SCENES, text);
  const [moodName, mood, moodWords] = pick(MOODS, text);

  const sc = scene || SCENES.cave;
  const md = mood || MOODS[DEFAULT_MOOD];
  const scenic = sceneName || 'cave';
  const moodd = moodName || DEFAULT_MOOD;

  return {
    id: `bgm_${scenic}_${Date.now().toString(36).slice(-4)}`,
    客户原话: text,
    用途: '场景 BGM，需无缝循环',
    触发: '进入该场景且非战斗时循环',
    情绪: md.情绪,
    情绪解释: md.人话,
    编制: sc.器乐,
    禁用: md.禁用,
    BPM: md.bpm,
    时长: md.时长,
    结构: '前 8 秒淡入，中段不要高潮，结尾能接回开头',
    分轨: ['drums', 'bass', 'pad', 'piano', 'other'],
    分层变体: sc.分层,
    bpm_grid: 120,
    grid_division: 4,
    生成参数: {
      model: 'mureka-9.5',
      duration: md.时长,
      n: 2,
      prompt: `${moodd === '恐怖' ? 'dark' : 'cinematic'} ${scenic}, ${md.bpm[0]}-${md.bpm[1]} bpm, ${md.情绪.join(', ')}, no vocals`
    },
    验收: {
      硬指标: {
        duration_ms: [md.时长 * 1000 - 2000, md.时长 * 1000 + 2000],
        peak_dbfs: [-3, -1],
        sample_rate: 44100,
        clipped_samples: 0,
        循环接缝: '首末 50ms 的 RMS 差小于 3dB，且无单采样跳变'
      },
      软指标: ['情绪对不对', '能不能一边听一边看提示不分心', '连听三遍不烦']
    },
    识别依据: {
      场景词: sceneWords,
      情绪词: moodWords,
      时长理由: `Mureka duration 最短 120 秒，定 ${md.时长} 秒可一次生成免裁剪`
    }
  };
}

/* ---------------- 音效 ---------------- */

function buildSfx(text) {
  const [archName, arch, archWords] = pick(SFX_ARCH, text);
  if (!arch) {
    throw new Error(`没认出音效类型。认识的词：${Object.values(SFX_ARCH).flatMap(a => a.keys).join('、')}`);
  }

  const segments = JSON.parse(JSON.stringify(arch.segments));
  const appliedSet = new Set();
  segments.forEach(seg => {
    MODIFIERS.forEach(m => {
      if (hits(text, m.keys).length) { m.apply(seg); appliedSet.add(m.note); }
    });
    seg.decay = +clamp(seg.decay, 0.02, 0.8).toFixed(3);
    seg.gain = +clamp(seg.gain, 0.2, 1.2).toFixed(2);
  });

  const multi = segments.length > 1;
  let totalSec = Math.max(...segments.map(s => s.t)) + (segments.at(-1).decay ?? 0.2) + 0.05;

  return {
    id: `sfx_${archName}_${Date.now().toString(36).slice(-4)}`,
    客户原话: text,
    用途: archName,
    art_style: 'pixel',
    sample_rate: 44100,
    bit_depth: 16,
    channels: 1,
    segments,
    verify: {
      duration_ms: [Math.round(totalSec * 1000 * 0.9), Math.round(totalSec * 1000 * 1.15)],
      peak_dbfs: [-6, -1],
      clipped_samples: 0,
      dc_offset_max: 0.01,
      head_silence_ms_max: 5,
      ...(multi ? { accent_windows: [[0, 0.0625], [0.125, 0.1875], [0.25, 0.34375]], accent_tolerance_db: 6 } : {})
    },
    识别依据: {
      原型词: archWords,
      修饰词: [...appliedSet],
      段数: segments.length,
      时长估算: `${(totalSec * 1000).toFixed(0)}ms`
    }
  };
}

/* ---------------- 模型档（未实测，接口先留） ---------------- */

async function buildByLlm(text, type) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('没有 DEEPSEEK_API_KEY，无法走模型档。规则档不需要 key。');

  const schemaHint = type === 'sfx'
    ? '输出 JSON：{segments:[{t,wave,freq_start,freq_end,freq_ramp,attack,sustain,decay,punch,lowpass,highpass,gain}],verify:{...}}'
    : '输出 JSON：{情绪:[三个词],编制:[...],禁用:[...],BPM:[下限,上限],时长:秒数,bpm_grid:120,grid_division:4,分层变体:{...}}';

  const resp = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: 'deepseek-flash',
      messages: [
        { role: 'system', content: `你把游戏场景描述拆成音频规格。只输出 JSON，不要解释。${schemaHint}` },
        { role: 'user', content: text }
      ],
      temperature: 0.2
    })
  });
  const data = await resp.json();
  const raw = data.choices?.[0]?.message?.content ?? '';
  const json = JSON.parse(raw.replace(/```json|```/g, '').trim());
  return { id: `gen_${Date.now().toString(36)}`, 客户原话: text, ...json };
}

/* ---------------- 入口 ---------------- */

const args = process.argv.slice(2);
const text = args.find(a => !a.startsWith('--'));
const typeIdx = args.indexOf('--type');
const type = typeIdx > -1 ? args[typeIdx + 1] : 'bgm';
const outIdx = args.indexOf('--out');
const outDir = outIdx > -1 ? args[outIdx + 1] : null;
const useLlm = args.includes('--llm');

if (!text) {
  console.error('用法: node specgen.mjs "一句关卡或音效描述" [--type bgm|sfx] [--out 目录] [--llm]');
  process.exit(1);
}

(async () => {
  let spec;
  try {
    spec = useLlm ? await buildByLlm(text, type) : (type === 'sfx' ? buildSfx(text) : buildBgm(text));
  } catch (e) {
    // 模型档失败就退回规则档，不让流程断
    if (useLlm) {
      console.error(`模型档失败：${e.message}，改用规则档`);
      spec = type === 'sfx' ? buildSfx(text) : buildBgm(text);
      spec.降级 = true;
    } else {
      console.error(e.message);
      process.exit(2);
    }
  }

  const json = JSON.stringify(spec, null, 2);
  console.log(json);

  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    const path = join(outDir, `${spec.id}.json`);
    writeFileSync(path, json);
    console.error(`\n已写出 ${path}`);
  }
})();
