/** Voice notes keep the original browser encoding, with a higher-quality speech target.
 * 160 kb/s x 120 s is about 2.4 MB, leaving headroom for the existing 5 MiB limit.
 * Capture/encoder settings are ideal hints; actual hardware and UA may differ. */
export const VOICE_BITRATE = 160_000;
export const VOICE_MAX_MS = 120_000;
export const VOICE_CAPTURE: MediaTrackConstraints = {
  sampleRate: { ideal: 48_000 },
  channelCount: { ideal: 1 },
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};
export const VOICE_TYPES = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
] as const;
export function isVoiceMime(value: string) {
  return ["audio/webm","audio/ogg","audio/mp4"].includes(value.split(";")[0].toLowerCase().trim());
}
export function voiceRecorder(stream: MediaStream, Recorder = MediaRecorder) {
  for (const mimeType of VOICE_TYPES) {
    if (Recorder.isTypeSupported && !Recorder.isTypeSupported(mimeType)) continue;
    try {
      return new Recorder(stream, { mimeType, audioBitsPerSecond: VOICE_BITRATE });
    } catch { /* a reported codec may still fail with this input; try the next supported encoder */ }
  }
  try {
    return new Recorder(stream, { audioBitsPerSecond: VOICE_BITRATE });
  } catch {
    return new Recorder(stream);
  }
}
