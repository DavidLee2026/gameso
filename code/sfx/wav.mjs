/**
 * Float32Array → 16bit 单声道 PCM WAV
 *
 * 自己写而不引第三方包，两个理由：
 * 1. 不引入依赖
 * 2. 采样率不会被某个包偷偷改成 48k（这是踩过的坑）
 */

export function encodeWav(samples, sampleRate = 44100, channels = 1) {
  const dataBytes = samples.length * channels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');

  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);          // fmt 块长度
  view.setUint16(20, 1, true);           // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); // 字节率
  view.setUint16(32, channels * 2, true); // 块对齐
  view.setUint16(34, 16, true);          // 位深

  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    const int16 = v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7FFF);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}
