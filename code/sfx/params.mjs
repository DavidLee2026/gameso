/**
 * spec 段 → jsfxr 参数
 *
 * 这是唯一与 jsfxr 强耦合的文件。将来换自研合成器，只改这里。
 *
 * jsfxr 的真实映射（2026-11-29 源码核对 + 实测确认）：
 *   基频：hz = 3528 * (p_base_freq^2 + 0.001)，反解 p = sqrt(hz/3528 - 0.001)
 *        p=1 时上限约 3531 Hz，超不过去
 *   包络：秒数 = p^2 * 100000 / 44100，反解 p = sqrt(sec * 0.441)
 *   滤波：p_lpf_freq 是系数不是 Hz，这里用 cbrt(hz/8000) 做近似映射
 *   增益：jsfxr 的 gain = exp(sound_vol) - 1，本项目改用渲染后乘系数，更可控
 */

import { sfxr } from 'jsfxr';

export const WAVE_TYPE = { square: 0, sawtooth: 1, sine: 2, noise: 3 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Hz → jsfxr 基频参数，上限约 3531 Hz */
export function hzToP(hz) {
  if (!hz || hz <= 0) return 0;
  return clamp(Math.sqrt(hz / 3528 - 0.001), 0, 1);
}

/** 秒 → jsfxr 包络参数 */
export function secToEnvP(sec) {
  if (!sec || sec <= 0) return 0;
  return clamp(Math.sqrt(sec * 0.441), 0, 1);
}

/** Hz → 低通参数（近似映射，jsfxr 的滤波不按 Hz 标定） */
export function hzToLpfP(hz) {
  if (hz == null) return 1;
  if (hz >= 18000) return 1;
  return clamp(Math.cbrt(hz / 8000), 0, 1);
}

/** Hz → 高通参数（近似映射） */
export function hzToHpfP(hz) {
  if (!hz || hz <= 20) return 0;
  return clamp(Math.cbrt(hz / 8000), 0, 1);
}

/** 一份完整的参数底稿，避免缺字段导致 NaN */
export function baseParams() {
  return sfxr.generate('tone', { sample_rate: 44100, sample_size: 16, sound_vol: 0.5 });
}

/**
 * 一个段落的 spec → jsfxr 完整参数
 * 支持两种亮度写法：brightness（0 到 1，推荐）或 lowpass（Hz，走近似映射）
 */
export function toJsfxrParams(seg) {
  const p = { ...baseParams() };

  p.wave_type = WAVE_TYPE[seg.wave] ?? 0;

  p.p_base_freq = hzToP(seg.freq_start);

  // p_freq_limit 一旦开启，jsfxr 会在频率降到该值时直接终止整个声音
  // v1 默认不开，只用 freq_ramp 做下滑，避免声音被提前截断
  p.p_freq_limit = seg.freq_hard_stop ? hzToP(seg.freq_end ?? seg.freq_start) : 0;

  p.p_freq_ramp = clamp(seg.freq_ramp ?? 0, -1, 1);
  p.p_freq_dramp = clamp(seg.freq_accel ?? 0, -1, 1);

  p.p_env_attack = secToEnvP(seg.attack ?? 0.001);
  p.p_env_sustain = secToEnvP(seg.sustain ?? 0.02);
  p.p_env_decay = secToEnvP(seg.decay ?? 0.1);
  p.p_env_punch = clamp(seg.punch ?? 0, 0, 1);

  p.p_vib_speed = clamp(seg.vibrato_speed ?? 0, 0, 1);
  p.p_vib_strength = clamp(seg.vibrato_depth ?? 0, 0, 1);

  p.p_arp_mod = clamp(seg.arpeggio ?? 0, -1, 1);
  p.p_arp_speed = clamp(seg.arpeggio_speed ?? 0, 0, 1);

  p.p_duty = clamp(seg.duty ?? 0.5, 0, 1);
  p.p_duty_ramp = clamp(seg.duty_ramp ?? 0, -1, 1);

  p.p_lpf_freq = seg.brightness != null
    ? clamp(seg.brightness, 0, 1)
    : hzToLpfP(seg.lowpass);
  p.p_lpf_ramp = clamp(seg.lowpass_ramp ?? 0, -1, 1);
  p.p_lpf_resonance = clamp(seg.resonance ?? 0, 0, 1);

  p.p_hpf_freq = hzToHpfP(seg.highpass);
  p.p_hpf_ramp = clamp(seg.highpass_ramp ?? 0, -1, 1);

  p.p_pha_offset = clamp(seg.phase_offset ?? 0, -1, 1);
  p.p_pha_ramp = clamp(seg.phase_ramp ?? 0, -1, 1);

  p.p_repeat_speed = clamp(seg.repeat ?? 0, 0, 1);

  p.sample_rate = 44100;
  p.sample_size = 16;
  p.sound_vol = 0.5;

  return p;
}
