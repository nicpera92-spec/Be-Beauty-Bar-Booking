import type { SfxPresetId, StudioAudioClip } from "./types";

export type SfxPresetMeta = {
  id: SfxPresetId;
  name: string;
  category: "Transition" | "Glamour" | "Impact" | "UI";
  durationSec: number;
};

export const SFX_PRESETS: SfxPresetMeta[] = [
  { id: "whoosh", name: "Silk Whoosh", category: "Transition", durationSec: 0.55 },
  { id: "shimmer-chime", name: "Luxury Chime", category: "Glamour", durationSec: 1.1 },
  { id: "sparkle-sweep", name: "Sparkle Sweep", category: "Glamour", durationSec: 0.9 },
  { id: "camera-shutter", name: "Camera Shutter", category: "UI", durationSec: 0.25 },
  { id: "pop", name: "Soft Pop", category: "UI", durationSec: 0.18 },
  { id: "soft-click", name: "Editorial Click", category: "UI", durationSec: 0.12 },
  { id: "bass-drop", name: "Cinematic Drop", category: "Impact", durationSec: 1.0 },
  { id: "riser", name: "Reveal Riser", category: "Transition", durationSec: 1.4 },
  { id: "glitch-zap", name: "Glitch Zap", category: "Impact", durationSec: 0.35 },
];

/**
 * Encodes an AudioBuffer (or stereo Float32Arrays) into a standard PCM 16-bit WAV Blob.
 */
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: "audio/wav" });
}

function encodeMonoPcmToWav(samples: Float32Array, sampleRate: number): Blob {
  const dataSize = samples.length * 2;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([ab], { type: "audio/wav" });
}

// Deterministic pseudo-random generator for clean noise synthesis
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

/**
 * Generates a royalty-free synthesized WAV Blob for a built-in CapCut-style SFX preset.
 * Runs synchronously with zero network requests and zero dependencies.
 */
export function generateSfxWavBlob(preset: SfxPresetId): { blob: Blob; durationSec: number } {
  const meta = SFX_PRESETS.find((p) => p.id === preset) ?? SFX_PRESETS[0];
  const sampleRate = 44100;
  const dur = meta.durationSec;
  const count = Math.max(1, Math.floor(sampleRate * dur));
  const data = new Float32Array(count);
  const rand = makeRng(preset.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7));

  let lp = 0;
  let hp = 0;

  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    const p = t / dur;
    let v = 0;

    if (preset === "whoosh") {
      const env = Math.sin(Math.PI * p) ** 1.6;
      const cutoff = 0.04 + 0.35 * Math.sin(Math.PI * p);
      const n = rand();
      lp = lp + cutoff * (n - lp);
      v = lp * env * 0.9;
    } else if (preset === "shimmer-chime") {
      const freqs = [1046.5, 1318.5, 1568.0, 2093.0, 2637.0];
      for (let k = 0; k < freqs.length; k++) {
        const delay = k * 0.045;
        if (t >= delay) {
          const lt = t - delay;
          const env = Math.exp(-lt * 4.2) * Math.min(1, lt * 120);
          v += Math.sin(2 * Math.PI * freqs[k] * lt) * env * 0.22;
        }
      }
    } else if (preset === "sparkle-sweep") {
      const notes = [880, 1108.7, 1318.5, 1760, 2217.5, 2637, 3520];
      for (let k = 0; k < notes.length; k++) {
        const start = (k / notes.length) * (dur * 0.55);
        if (t >= start) {
          const lt = t - start;
          const env = Math.exp(-lt * 7.5) * Math.min(1, lt * 160);
          v += Math.sin(2 * Math.PI * notes[k] * lt) * env * 0.18;
        }
      }
    } else if (preset === "camera-shutter") {
      const click1 = t < 0.03 ? Math.exp(-t * 140) * rand() : 0;
      const click2 = t > 0.065 && t < 0.11 ? Math.exp(-(t - 0.065) * 110) * rand() : 0;
      const mech = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 45) * 0.35;
      v = (click1 * 0.9 + click2 * 0.75 + mech) * 0.9;
    } else if (preset === "pop") {
      const freq = 520 - 340 * p;
      const env = Math.exp(-t * 26) * Math.min(1, t * 250);
      v = Math.sin(2 * Math.PI * freq * t) * env * 0.85;
    } else if (preset === "soft-click") {
      const env = Math.exp(-t * 95);
      v = (Math.sin(2 * Math.PI * 1400 * t) * 0.6 + rand() * 0.3) * env * 0.7;
    } else if (preset === "bass-drop") {
      const freq = 135 * Math.exp(-t * 2.8) + 36;
      const env = Math.exp(-t * 2.6) * Math.min(1, t * 180);
      const sub = Math.sin(2 * Math.PI * freq * t);
      const punch = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 35) * 0.4;
      v = (sub * 0.85 + punch) * env;
    } else if (preset === "riser") {
      const env = (p ** 1.8) * (p > 0.95 ? (1 - p) / 0.05 : 1);
      const freq = 140 + 980 * (p ** 2.1);
      const n = rand();
      lp = lp + (0.03 + 0.3 * p) * (n - lp);
      hp = n - lp;
      v = (Math.sin(2 * Math.PI * freq * t) * 0.35 + hp * 0.45) * env * 0.85;
    } else if (preset === "glitch-zap") {
      const step = Math.floor(t * 45);
      const freq = 240 + ((step * 373) % 1400);
      const env = Math.exp(-t * 8.5);
      const sq = Math.sin(2 * Math.PI * freq * t) >= 0 ? 1 : -1;
      v = (sq * 0.45 + rand() * 0.35) * env * 0.65;
    }

    data[i] = Math.max(-0.95, Math.min(0.95, v));
  }

  return { blob: encodeMonoPcmToWav(data, sampleRate), durationSec: dur };
}

export function createSfxAudioClip(preset: SfxPresetId, startSec: number): StudioAudioClip {
  const meta = SFX_PRESETS.find((p) => p.id === preset) ?? SFX_PRESETS[0];
  const { blob, durationSec } = generateSfxWavBlob(preset);
  return {
    id: `sfx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: "sfx",
    name: meta.name,
    mimeType: "audio/wav",
    blob,
    objectUrl: URL.createObjectURL(blob),
    sourceDuration: durationSec,
    startSec: Math.max(0, Number(startSec.toFixed(2))),
    trimStart: 0,
    durationSec,
    volume: 0.85,
    speed: 1,
    fadeInSec: 0,
    fadeOutSec: 0.05,
    sfxPreset: preset,
  };
}
