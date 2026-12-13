/* ════════════════════════════════════════════════════════════════════════
   Client-side Web Audio API helpers for the Voice Timeline Editor:
     - Decode uploaded/recorded audio (mp3, wav, m4a, ogg, webm)
     - Extract normalized waveform peaks for Canvas rendering
     - Trim (keep [start, end]) or Cut (remove [start, end]) AudioBuffer
     - Encode edited AudioBuffer as mono 16kHz/24kHz PCM WAV for STT
   ════════════════════════════════════════════════════════════════════════ */

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const arrayBuf = await blob.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 160): number[] {
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < bars; i++) {
    const start = i * step;
    const end = Math.min(ch.length, start + step);
    let max = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(ch[j]);
      if (v > max) max = v;
    }
    peaks.push(max);
    if (max > maxPeak) maxPeak = max;
  }
  return peaks.map((p) => Math.max(0.06, p / maxPeak));
}

function createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const out = ctx.createBuffer(channels, Math.max(1, length), sampleRate);
  void ctx.close().catch(() => undefined);
  return out;
}

/** Keep ONLY [startSec, endSec] */
export function trimAudioBuffer(buffer: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const sr = buffer.sampleRate;
  const start = Math.max(0, Math.min(buffer.length - 1, Math.floor(startSec * sr)));
  const end = Math.max(start + 1, Math.min(buffer.length, Math.floor(endSec * sr)));
  const len = end - start;
  const out = createBuffer(buffer.numberOfChannels, len, sr);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    out.getChannelData(c).set(src.subarray(start, end));
  }
  return out;
}

/** Remove [startSec, endSec] and stitch before + after */
export function cutAudioBuffer(buffer: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const sr = buffer.sampleRate;
  const start = Math.max(0, Math.min(buffer.length, Math.floor(startSec * sr)));
  const end = Math.max(start, Math.min(buffer.length, Math.floor(endSec * sr)));
  const newLen = buffer.length - (end - start);
  if (newLen < sr * 0.25) {
    throw new Error('حداقل ۰.۲۵ ثانیه صدا باید باقی بماند.');
  }
  const out = createBuffer(buffer.numberOfChannels, newLen, sr);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    const dst = out.getChannelData(c);
    if (start > 0) dst.set(src.subarray(0, start), 0);
    if (end < buffer.length) dst.set(src.subarray(end), start);
  }
  return out;
}

/** Mix down to mono 16kHz PCM WAV (compact, ideal for STT APIs) */
export function audioBufferToWavBlob(buffer: AudioBuffer, targetSampleRate = 16000): Blob {
  const srcRate = buffer.sampleRate;
  const ratio = srcRate / targetSampleRate;
  const outLen = Math.max(1, Math.floor(buffer.length / ratio));
  const mono = new Float32Array(outLen);
  const channels = buffer.numberOfChannels;

  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx0 = Math.min(buffer.length - 1, Math.floor(pos));
    const idx1 = Math.min(buffer.length - 1, idx0 + 1);
    const frac = pos - idx0;
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const ch = buffer.getChannelData(c);
      sum += ch[idx0] * (1 - frac) + ch[idx1] * frac;
    }
    mono[i] = Math.max(-1, Math.min(1, sum / channels));
  }

  const dataBytes = outLen * 2;
  const wav = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(wav);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    const s = mono[i];
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([wav], { type: 'audio/wav' });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('خواندن فایل صوتی ناموفق بود.'));
    reader.readAsDataURL(blob);
  });
}

export function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Split an AudioBuffer into <=chunkDurationSec pieces so long recordings
 *  upload reliably in small chunks with real-time progress feedback. */
export function splitAudioBufferChunks(buffer: AudioBuffer, chunkDurationSec = 60): AudioBuffer[] {
  if (buffer.duration <= chunkDurationSec) return [buffer];
  const chunks: AudioBuffer[] = [];
  for (let start = 0; start < buffer.duration; start += chunkDurationSec) {
    const end = Math.min(buffer.duration, start + chunkDurationSec);
    if (end - start >= 0.25) {
      chunks.push(trimAudioBuffer(buffer, start, end));
    }
  }
  return chunks.length ? chunks : [buffer];
}

/** Check if an AudioBuffer chunk is effectively silent so we skip paying for STT on silence. */
export function isAudioBufferSilent(buffer: AudioBuffer, threshold = 0.002): boolean {
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / 4000));
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i < ch.length; i += step) {
    sumSq += ch[i] * ch[i];
    count++;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  return rms < threshold;
}
