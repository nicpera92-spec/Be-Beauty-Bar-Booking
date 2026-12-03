import type { ComputedTimeline, StudioProject } from "./types";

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
 * Lightweight on-device BPM estimator using onset energy autocorrelation (70–150 BPM).
 * Used for optional "Beat-sync" automatic clip pacing.
 */
export function estimateBpmFromBuffer(buffer: AudioBuffer): number | null {
  try {
    const channel = buffer.getChannelData(0);
    const sampleRate = buffer.sampleRate;
    // Analyse up to the first 30 seconds
    const maxSamples = Math.min(channel.length, sampleRate * 30);
    const hop = Math.max(256, Math.floor(sampleRate / 100)); // ~100 energy frames/sec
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

    // Positive first-order difference (onset strength)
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
 * Renders the final mixed stereo AudioBuffer (music + optional original clip audio)
 * with smooth fade-in and fade-out, ready for AAC encoding in the MP4 exporter.
 */
export async function buildMixedAudioBuffer(
  project: StudioProject,
  timeline: ComputedTimeline
): Promise<AudioBuffer | null> {
  const hasMusic = Boolean(project.music);
  const hasClipAudio =
    project.keepClipAudio && project.clips.some((clip) => clip.kind === "video");
  if (!hasMusic && !hasClipAudio) return null;

  const totalSec = timeline.totalDurationSec;
  const totalSamples = Math.max(1, Math.ceil(totalSec * TARGET_SAMPLE_RATE));

  const OfflineCtor =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtor) return null;

  const offline = new OfflineCtor(2, totalSamples, TARGET_SAMPLE_RATE);
  let attachedSources = 0;

  // 1. Background music track with start offset, looping if shorter, and smooth fade-in/out
  if (project.music) {
    try {
      const musicBuf = await decodeAudioBlob(project.music.blob);
      const startOffset = Math.max(
        0,
        Math.min(Math.max(0, musicBuf.duration - 0.5), project.music.startOffset || 0)
      );
      const volume = Math.max(0, Math.min(1, project.music.volume ?? 0.85));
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
        offset = 0; // Loop from start if track finishes early
      }
      attachedSources++;
    } catch {
      // Ignore unreadable music gracefully
    }
  }

  // 2. Optional original video clip audio (ducked slightly when music is present)
  if (hasClipAudio) {
    const clipVol = hasMusic ? 0.45 : 0.95;
    for (const seg of timeline.segments) {
      if (seg.kind !== "clip") continue;
      const clip = project.clips[seg.clipIndex];
      if (!clip || clip.kind !== "video") continue;
      try {
        const decoded = await decodeAudioBlob(clip.blob);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(clipVol, seg.startSec);
        src.connect(gain);
        gain.connect(offline.destination);
        const offset = Math.max(0, Math.min(decoded.duration - 0.1, clip.trimStart || 0));
        const dur = Math.min(seg.durationSec, Math.max(0.05, decoded.duration - offset));
        src.start(seg.startSec, offset, dur);
        attachedSources++;
      } catch {
        // Video clip may not contain an audio track; skip cleanly
      }
    }
  }

  if (attachedSources === 0) return null;
  return await offline.startRendering();
}
