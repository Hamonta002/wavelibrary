export interface PreviewClipOptions {
  startSec: number;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
}

/** Encodes a Web Audio AudioBuffer as a 16-bit PCM WAV Blob. */
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const numFrames = buffer.length;
  const dataSize = numFrames * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = channels[ch]?.[i] ?? 0;
      const clamped = Math.max(-1, Math.min(1, sample));
      const pcm = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, pcm, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: "audio/wav" });
}

export function buildPreviewClipFilename(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "track"}-preview-clip.wav`;
}

/**
 * Generates a trimmed, faded preview clip WAV Blob from a local audio File using
 * the Web Audio API (runs completely inside the browser, no server required).
 */
export async function generatePreviewClipWav(
  file: Blob,
  options: PreviewClipOptions
): Promise<{ blob: Blob; durationSec: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Your browser does not support Web Audio preview generation.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer);
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }

  const safeStart = Math.max(0, Math.min(options.startSec, Math.max(0, decoded.duration - 1)));
  const maxAvailable = Math.max(1, decoded.duration - safeStart);
  const clipDuration = Math.max(1, Math.min(options.durationSec, maxAvailable));
  const frameCount = Math.max(1, Math.floor(clipDuration * decoded.sampleRate));

  const offlineCtx = new OfflineAudioContext(
    Math.min(2, decoded.numberOfChannels),
    frameCount,
    decoded.sampleRate
  );
  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;

  const gain = offlineCtx.createGain();
  const fadeIn = Math.max(0, Math.min(options.fadeInSec, clipDuration / 2));
  const fadeOut = Math.max(0, Math.min(options.fadeOutSec, clipDuration / 2));

  if (fadeIn > 0) {
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(1, fadeIn);
  } else {
    gain.gain.setValueAtTime(1, 0);
  }

  if (fadeOut > 0) {
    const fadeStart = Math.max(fadeIn, clipDuration - fadeOut);
    gain.gain.setValueAtTime(1, fadeStart);
    gain.gain.linearRampToValueAtTime(0, clipDuration);
  }

  source.connect(gain);
  gain.connect(offlineCtx.destination);
  source.start(0, safeStart, clipDuration);

  const rendered = await offlineCtx.startRendering();
  return {
    blob: encodeAudioBufferToWav(rendered),
    durationSec: clipDuration,
  };
}
