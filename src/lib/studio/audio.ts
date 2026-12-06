import { encodeAudioBufferToWav } from "./sfx";
import type { ComputedTimeline, StudioAudioClip, StudioClip, StudioProject } from "./types";

const TARGET_SAMPLE_RATE = 48000;

function getAudioContextCtor(): typeof AudioContext {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const ctor = w.AudioContext || w.webkitAudioContext;
  if (!ctor) {
    throw new Error("Web Audio API is not available in this browser.");
  }
  return ctor;
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const Ctor = getAudioContextCtor();
  const ctx = new Ctor();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Extracts a video clip's audio track into a standalone WAV StudioAudioClip (CapCut Extract Audio).
 */
export async function extractAudioFromVideoClip(
  clip: StudioClip,
  startSec = 0
): Promise<StudioAudioClip> {
  const decoded = await decodeAudioBlob(clip.blob);
  const wavBlob = encodeAudioBufferToWav(decoded);
  return {
    id: `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: "extracted",
    name: `${clip.name.replace(/\.[^.]+$/, "")} (Audio)`,
    mimeType: "audio/wav",
    blob: wavBlob,
    objectUrl: URL.createObjectURL(wavBlob),
    sourceDuration: decoded.duration,
    startSec: Math.max(0, Number(startSec.toFixed(2))),
    trimStart: clip.trimStart || 0,
    durationSec: Number(Math.max(0.5, decoded.duration - (clip.trimStart || 0)).toFixed(2)),
    volume: 1,
    speed: clip.speed ?? 1,
    fadeInSec: 0.05,
    fadeOutSec: 0.15,
  };
}

/**
 * Lightweight on-device BPM estimator using onset energy autocorrelation (70–150 BPM).
 * Used for optional "Beat-sync" automatic clip pacing.
 */
export function estimateBpmFromBuffer(buffer: AudioBuffer): number | null {
  try {
    const channel = buffer.getChannelData(0);
    const sampleRate = buffer.sampleRate;
    const maxSamples = Math.min(channel.length, sampleRate * 30);
    const hop = Math.max(256, Math.floor(sampleRate / 100));
    const frameCount = Math.floor(maxSamples / hop);
    if (frameCount < 200) return null;

    const energies = new Float32Array(frameCount);
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      const start = i * hop;
      for (let j = 0; j < hop; j++) {
        const v = channel[start + j];
        sum += v * v;
      }
      energies[i] = Math.sqrt(sum / hop);
    }

    const flux = new Float32Array(frameCount);
    for (let i = 1; i < frameCount; i++) {
      const diff = energies[i] - energies[i - 1];
      flux[i] = diff > 0 ? diff : 0;
    }

    const fps = sampleRate / hop;
    const minLag = Math.floor((fps * 60) / 150);
    const maxLag = Math.ceil((fps * 60) / 72);

    let bestLag = -1;
    let bestScore = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let score = 0;
      for (let i = lag; i < frameCount; i++) {
        score += flux[i] * flux[i - lag];
      }
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }

    if (bestLag <= 0 || bestScore <= 0) return null;
    const bpm = Math.round((fps * 60) / bestLag);
    if (bpm < 70 || bpm > 155) return null;
    return bpm;
  } catch {
    return null;
  }
}

/**
 * Reverses audio sample values in place (used when rendering reversed video clip audio).
 */
export function reverseFloat32SamplesInPlace(samples: Float32Array): Float32Array {
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const tmp = samples[lo];
    samples[lo] = samples[hi];
    samples[hi] = tmp;
    lo++;
    hi--;
  }
  return samples;
}

/**
 * Builds a reversed slice of `decoded` audio covering [offsetSec, offsetSec+durSec).
 * Used for reversed clip audio in export (and preview helpers).
 */
export function createReversedClipAudioSlice(
  ctx: { createBuffer: OfflineAudioContext["createBuffer"] },
  decoded: AudioBuffer,
  offsetSec: number,
  durSec: number
): AudioBuffer {
  const sr = decoded.sampleRate;
  const startSample = Math.max(0, Math.min(decoded.length - 1, Math.floor(offsetSec * sr)));
  const frameCount = Math.max(
    1,
    Math.min(decoded.length - startSample, Math.max(1, Math.ceil(Math.max(0.01, durSec) * sr)))
  );
  const reversedBuf = ctx.createBuffer(decoded.numberOfChannels, frameCount, sr);
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    const src = decoded.getChannelData(ch);
    const dst = reversedBuf.getChannelData(ch);
    for (let i = 0; i < frameCount; i++) {
      dst[i] = src[startSample + frameCount - 1 - i] ?? 0;
    }
  }
  return reversedBuf;
}

/** Source-range helpers shared by export + preview for reversed clip audio. */
export function getClipAudioSourceWindow(
  clip: Pick<StudioClip, "trimStart" | "speed" | "sourceDuration">,
  segDurationSec: number,
  decodedDurationSec: number
): { offsetSec: number; durSec: number } {
  const spd = Math.max(0.25, Math.min(4, clip.speed ?? 1));
  const offset = Math.max(0, Math.min(Math.max(0, decodedDurationSec - 0.05), clip.trimStart || 0));
  const availSource = Math.max(0.05, decodedDurationSec - offset);
  const dur = Math.min(Math.max(0.05, segDurationSec) * spd, availSource);
  return { offsetSec: offset, durSec: dur };
}

/**
 * Renders the final mixed stereo AudioBuffer (music + multi-track SFX/voiceovers + original clip audio)
 * with smooth fade-in/fade-out and speed control, ready for AAC/Opus encoding in the MP4 exporter.
 */
export async function buildMixedAudioBuffer(
  project: StudioProject,
  timeline: ComputedTimeline
): Promise<AudioBuffer | null> {
  const extraTracks = (project.audioTracks ?? []).filter((t) => !t.muted && t.volume > 0.01);
  const hasMusic = Boolean(project.music);
  const hasExtraAudio = extraTracks.length > 0;
  const hasClipAudio =
    project.keepClipAudio &&
    project.clips.some(
      (clip) => !clip.isPlaceholder && clip.kind === "video" && !clip.muted && (clip.volume ?? 1) > 0.01
    );

  if (!hasMusic && !hasExtraAudio && !hasClipAudio) return null;

  const totalSec = timeline.totalDurationSec;
  const totalSamples = Math.max(1, Math.ceil(totalSec * TARGET_SAMPLE_RATE));

  const OfflineCtor =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtor) return null;

  const offline = new OfflineCtor(2, totalSamples, TARGET_SAMPLE_RATE);
  let attachedSources = 0;

  // 1. Primary background music track
  if (project.music) {
    try {
      const musicBuf = await decodeAudioBlob(project.music.blob);
      const startOffset = Math.max(
        0,
        Math.min(Math.max(0, musicBuf.duration - 0.5), project.music.startOffset || 0)
      );
      const volume = Math.max(0, Math.min(2, project.music.volume ?? 0.85));
      const fadeIn = Math.max(0, Math.min(totalSec * 0.4, project.music.fadeInSec ?? 0.8));
      const fadeOut = Math.max(0, Math.min(totalSec * 0.45, project.music.fadeOutSec ?? 1.4));

      const gain = offline.createGain();
      gain.gain.setValueAtTime(fadeIn > 0.05 ? 0.001 : volume, 0);
      if (fadeIn > 0.05) {
        gain.gain.linearRampToValueAtTime(volume, fadeIn);
      }
      if (fadeOut > 0.05 && totalSec - fadeOut > fadeIn) {
        gain.gain.setValueAtTime(volume, Math.max(fadeIn, totalSec - fadeOut));
        gain.gain.linearRampToValueAtTime(0.0001, totalSec);
      }
      gain.connect(offline.destination);

      let cursor = 0;
      let offset = startOffset;
      while (cursor < totalSec - 0.02) {
        const src = offline.createBufferSource();
        src.buffer = musicBuf;
        const available = Math.max(0.1, musicBuf.duration - offset);
        const playDur = Math.min(available, totalSec - cursor);
        src.connect(gain);
        src.start(cursor, offset, playDur);
        cursor += playDur;
        offset = 0;
      }
      attachedSources++;
    } catch {
      // Skip unreadable music
    }
  }

  // 2. Multi-track Audio Clips (SFX, Voiceovers, Extra Music, Extracted Audio)
  for (const track of extraTracks) {
    if (track.startSec >= totalSec) continue;
    try {
      const buf = await decodeAudioBlob(track.blob);
      const spd = Math.max(0.5, Math.min(2, track.speed || 1));
      const trim = Math.max(0, Math.min(buf.duration - 0.05, track.trimStart || 0));
      const maxSourcePlay = Math.max(0.05, (buf.duration - trim) / spd);
      const dur = Math.min(track.durationSec, maxSourcePlay, totalSec - track.startSec);
      if (dur <= 0.02) continue;

      const vol = Math.max(0, Math.min(2, track.volume ?? 1));
      const fadeIn = Math.max(0, Math.min(dur * 0.45, track.fadeInSec || 0));
      const fadeOut = Math.max(0, Math.min(dur * 0.45, track.fadeOutSec || 0));

      const gain = offline.createGain();
      gain.gain.setValueAtTime(fadeIn > 0.02 ? 0.001 : vol, track.startSec);
      if (fadeIn > 0.02) {
        gain.gain.linearRampToValueAtTime(vol, track.startSec + fadeIn);
      }
      if (fadeOut > 0.02 && dur - fadeOut > fadeIn) {
        gain.gain.setValueAtTime(vol, track.startSec + dur - fadeOut);
        gain.gain.linearRampToValueAtTime(0.0001, track.startSec + dur);
      }
      gain.connect(offline.destination);

      const src = offline.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = spd;
      src.connect(gain);
      src.start(track.startSec, trim, dur * spd);
      attachedSources++;
    } catch {
      // Skip unreadable track
    }
  }

  // 3. Original video clip audio (honouring per-clip volume, mute & speed)
  if (hasClipAudio) {
    const baseDuck = hasMusic ? 0.55 : 1;
    for (const seg of timeline.segments) {
      if (seg.kind !== "clip") continue;
      const clip = project.clips[seg.clipIndex];
      if (!clip || clip.isPlaceholder || clip.kind !== "video" || clip.muted) continue;
      const clipVol = Math.max(0, Math.min(2, (clip.volume ?? 1) * baseDuck));
      if (clipVol <= 0.01) continue;
      try {
        const decoded = await decodeAudioBlob(clip.blob);
        const spd = Math.max(0.25, Math.min(4, clip.speed ?? 1));
        const { offsetSec: offset, durSec: dur } = getClipAudioSourceWindow(
          clip,
          seg.durationSec,
          decoded.duration
        );
        const src = offline.createBufferSource();
        const gain = offline.createGain();
        gain.gain.setValueAtTime(clipVol, seg.startSec);
        src.connect(gain);
        gain.connect(offline.destination);
        if (clip.reversed) {
          // Pre-reverse the exact source window, then play at clip speed so
          // timeline duration stays seg.durationSec (wall = dur / spd).
          const reversed = createReversedClipAudioSlice(offline, decoded, offset, dur);
          src.buffer = reversed;
          src.playbackRate.value = spd;
          src.start(seg.startSec, 0, Math.min(dur, reversed.duration));
        } else {
          src.buffer = decoded;
          src.playbackRate.value = spd;
          src.start(seg.startSec, offset, dur);
        }
        attachedSources++;
      } catch {
        // Video clip may have no audio track
      }
    }
  }

  if (attachedSources === 0) return null;
  return await offline.startRendering();
}
