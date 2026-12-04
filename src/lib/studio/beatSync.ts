import type { StudioMusicTrack, StudioProject, TransitionStyle } from "./types";

export type BeatGridResult = {
  bpm: number | null;
  firstBeatSec: number;
  beatTimesSec: number[];
};

/**
 * Pure-JS beat & tempo detector operating on mono PCM samples (Float32Array).
 * Computes RMS onset energy flux, finds BPM via autocorrelation (preferring 85–150 BPM),
 * phase-locks to the strongest beat offset, and generates crisp beat timestamps across the track.
 */
export function detectBeatGridFromChannelData(
  channel: Float32Array,
  sampleRate: number,
  durationSec: number
): BeatGridResult {
  try {
    if (!channel || channel.length === 0 || sampleRate <= 0 || durationSec <= 0.5) {
      return { bpm: null, firstBeatSec: 0, beatTimesSec: [] };
    }

    // Analyze up to first 45s for BPM + phase (fast on phones: ~4,500 frames)
    const maxSamples = Math.min(channel.length, Math.floor(sampleRate * 45));
    const hop = Math.max(256, Math.floor(sampleRate / 100)); // ~10ms hop
    const frameCount = Math.floor(maxSamples / hop);
    if (frameCount < 160) {
      return { bpm: null, firstBeatSec: 0, beatTimesSec: [] };
    }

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

    // Half-wave rectified onset flux (captures percussive hits & kick/snare attacks)
    const flux = new Float32Array(frameCount);
    let fluxMean = 0;
    for (let i = 1; i < frameCount; i++) {
      const diff = energies[i] - energies[i - 1];
      if (diff > 0) {
        flux[i] = diff;
        fluxMean += diff;
      }
    }
    fluxMean /= frameCount;
    if (fluxMean <= 1e-6) {
      return { bpm: null, firstBeatSec: 0, beatTimesSec: [] };
    }

    // Subtract adaptive local mean so sustained pads don't blur beats
    for (let i = 0; i < frameCount; i++) {
      flux[i] = Math.max(0, flux[i] - fluxMean * 0.65);
    }

    const fps = sampleRate / hop;
    const minLag = Math.max(1, Math.floor((fps * 60) / 160)); // 160 BPM
    const maxLag = Math.min(frameCount - 1, Math.ceil((fps * 60) / 72)); // 72 BPM

    let bestLag = -1;
    let bestScore = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let score = 0;
      const pairs = frameCount - lag;
      for (let i = lag; i < frameCount; i++) {
        score += flux[i] * flux[i - lag];
      }
      score /= Math.max(1, pairs);

      // Gentle perceptual prior favouring typical Reels music tempos (95–138 BPM)
      const candBpm = (fps * 60) / lag;
      const prior =
        candBpm >= 95 && candBpm <= 138
          ? 1.12
          : candBpm >= 82 && candBpm <= 150
          ? 1.0
          : 0.9;
      const weighted = score * prior;
      if (weighted > bestScore) {
        bestScore = weighted;
        bestLag = lag;
      }
    }

    if (bestLag <= 0 || bestScore <= 0) {
      return { bpm: null, firstBeatSec: 0, beatTimesSec: [] };
    }

    let bpm = Math.round((fps * 60) / bestLag);
    // Fold extreme half-time / double-time into usable dance/reel tempo
    while (bpm < 78) bpm *= 2;
    while (bpm > 156) bpm = Math.round(bpm / 2);

    const beatSec = 60 / bpm;
    const beatFrames = beatSec * fps;

    // Phase-lock: find the sub-beat offset [0..beatFrames) whose comb aligns best with onset peaks
    const steps = Math.max(12, Math.min(60, Math.round(beatFrames)));
    let bestPhaseIdx = 0;
    let bestPhaseEnergy = -1;
    for (let p = 0; p < steps; p++) {
      const startFrame = (p / steps) * beatFrames;
      let phaseEnergy = 0;
      for (let f = startFrame; f < frameCount; f += beatFrames) {
        const idx = Math.round(f);
        if (idx >= 0 && idx < frameCount) {
          // Small +/- 1 frame window for tolerance
          const localPeak = Math.max(
            flux[idx],
            idx > 0 ? flux[idx - 1] * 0.85 : 0,
            idx + 1 < frameCount ? flux[idx + 1] * 0.85 : 0
          );
          phaseEnergy += localPeak;
        }
      }
      if (phaseEnergy > bestPhaseEnergy) {
        bestPhaseEnergy = phaseEnergy;
        bestPhaseIdx = p;
      }
    }

    const firstBeatSec = Number(((bestPhaseIdx / steps) * beatSec).toFixed(3));
    const beatTimesSec: number[] = [];
    const safeDur = Math.max(durationSec, frameCount / fps);
    for (let t = firstBeatSec; t <= safeDur + 0.01; t += beatSec) {
      beatTimesSec.push(Number(t.toFixed(3)));
    }

    return { bpm, firstBeatSec, beatTimesSec };
  } catch {
    return { bpm: null, firstBeatSec: 0, beatTimesSec: [] };
  }
}

export function detectBeatGridFromBuffer(buffer: AudioBuffer): BeatGridResult {
  return detectBeatGridFromChannelData(buffer.getChannelData(0), buffer.sampleRate, buffer.duration);
}

/**
 * Maps a music track's detected beats into timeline coordinates (accounting for startOffset and looping).
 */
export function getTimelineBeatTimes(
  music: StudioMusicTrack | null | undefined,
  totalDurationSec: number
): number[] {
  if (!music || totalDurationSec <= 0) return [];
  const startOffset = Math.max(0, music.startOffset || 0);
  const trackDur = Math.max(0.5, music.duration || 30);

  // Use stored beat timestamps when present; otherwise synthesize clean grid from detectedBpm
  const rawBeats =
    music.beatTimesSec && music.beatTimesSec.length > 0
      ? music.beatTimesSec
      : music.detectedBpm && music.detectedBpm >= 60
      ? (() => {
          const step = 60 / music.detectedBpm;
          const out: number[] = [];
          for (let t = 0; t < trackDur; t += step) out.push(Number(t.toFixed(3)));
          return out;
        })()
      : [];

  if (rawBeats.length === 0) return [];

  const result: number[] = [];
  // Walk across loops of the music track covering totalDurationSec
  let cursor = 0;
  let offset = startOffset % trackDur;
  let guard = 0;
  while (cursor < totalDurationSec && guard < 12) {
    const segEnd = trackDur;
    for (const bt of rawBeats) {
      if (bt + 0.005 < offset) continue;
      const tlTime = cursor + (bt - offset);
      if (tlTime > totalDurationSec + 0.01) break;
      if (tlTime >= 0.05) {
        result.push(Number(tlTime.toFixed(3)));
      }
    }
    cursor += Math.max(0.5, segEnd - offset);
    offset = 0;
    guard++;
  }

  return result;
}

const BEAT_TRANSITION_CYCLE: TransitionStyle[] = [
  "zoom-dissolve",
  "wipe-left",
  "light-leak",
  "whip-blur",
  "crossfade",
];

/**
 * Snaps every clip's duration and cut transition in the project onto the music's beat grid.
 * Switches to manual timeline mode so every beat-aligned duration is preserved in preview and export.
 */
export function snapClipsToBeats(
  project: StudioProject,
  beatsPerCut: 1 | 2 | 4 | 8 = 4,
  opts?: { applyPunchyTransitions?: boolean }
): { project: StudioProject; snappedCount: number; bpm: number; beatIntervalSec: number } | null {
  if (!project.music || project.clips.length === 0) return null;
  const bpm = project.music.detectedBpm ?? 120;
  if (bpm < 50 || bpm > 220) return null;

  const beatSec = 60 / bpm;
  const targetStepSec = beatSec * beatsPerCut;

  // Build timeline beat marks up to generous horizon
  const horizon = Math.max(60, project.clips.length * Math.max(4, targetStepSec * 2));
  const beatTimes = getTimelineBeatTimes(project.music, horizon);

  // Pick cut targets spaced by beatsPerCut beats
  const cutTargets: number[] = [];
  if (beatTimes.length >= beatsPerCut) {
    for (let i = beatsPerCut - 1; i < beatTimes.length; i += beatsPerCut) {
      cutTargets.push(beatTimes[i]);
    }
  }

  let cursor = 0;
  let cutIdx = 0;
  const transitionDur = Number(Math.max(0.18, Math.min(0.45, beatSec * 0.55)).toFixed(2));

  const nextClips = project.clips.map((clip, idx) => {
    // Advance cutIdx to the next beat boundary at least 0.65s ahead of cursor
    while (cutIdx < cutTargets.length && cutTargets[cutIdx] < cursor + 0.65) {
      cutIdx++;
    }
    let dur = cutIdx < cutTargets.length ? cutTargets[cutIdx] - cursor : targetStepSec;
    cutIdx++;

    // Clamp to readable bounds & video source length
    dur = Math.max(0.65, Math.min(7.5, dur));
    if (!clip.isPlaceholder && clip.kind === "video" && clip.sourceDuration > 0.65) {
      const avail = Math.max(
        0.65,
        (clip.sourceDuration - (clip.trimStart || 0)) / Math.max(0.25, clip.speed || 1)
      );
      if (avail < dur) {
        // Snap down to nearest beat multiple that fits the video clip
        const fittingBeats = Math.max(1, Math.floor(avail / beatSec));
        dur = Math.max(0.65, Math.min(avail, fittingBeats * beatSec));
      }
    }

    dur = Number(dur.toFixed(2));
    cursor += dur;

    const nextTransition: TransitionStyle =
      idx === 0
        ? "none"
        : opts?.applyPunchyTransitions
        ? BEAT_TRANSITION_CYCLE[(idx - 1) % BEAT_TRANSITION_CYCLE.length]
        : clip.transitionIn && clip.transitionIn !== "none"
        ? clip.transitionIn
        : project.transition !== "none"
        ? project.transition
        : "crossfade";

    return {
      ...clip,
      durationSec: dur,
      transitionIn: nextTransition,
      transitionDurationSec: idx === 0 ? 0 : transitionDur,
    };
  });

  return {
    snappedCount: nextClips.length,
    bpm,
    beatIntervalSec: Number(targetStepSec.toFixed(2)),
    project: {
      ...project,
      timingMode: "beat-sync",
      useManualTimeline: true,
      clips: nextClips,
      updatedAt: Date.now(),
    },
  };
}
