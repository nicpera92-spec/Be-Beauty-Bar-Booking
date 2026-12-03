import type { StudioTextLayer } from "./types";

function parseSrtTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return h * 3600 + min * 60 + sec + ms / 1000;
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(
    2,
    "0"
  )},${String(Math.min(999, ms)).padStart(3, "0")}`;
}

export function makeDefaultCaptionLayer(
  text: string,
  startSec: number,
  durationSec: number
): StudioTextLayer {
  return {
    id: `cap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    text: text.trim(),
    startSec: Math.max(0, Number(startSec.toFixed(2))),
    durationSec: Math.max(0.4, Number(durationSec.toFixed(2))),
    x: 0.5,
    y: 0.78,
    fontFamily: "modern",
    fontSize: 44,
    bold: true,
    italic: false,
    uppercase: false,
    letterSpacing: 0.5,
    align: "center",
    color: "#ffffff",
    strokeColor: "#000000",
    strokeWidth: 4,
    bgColor: "#080b12",
    bgOpacity: 0.72,
    shadow: true,
    rotation: 0,
    opacity: 1,
    animation: "karaoke",
    stylePreset: "caption-pill",
    isCaption: true,
  };
}

/**
 * Parses an .srt subtitle string into timed StudioTextLayer captions.
 */
export function parseSrtToCaptions(srt: string): StudioTextLayer[] {
  const blocks = srt
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n{2,}/);
  const layers: StudioTextLayer[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx === -1) continue;
    const [rawStart, rawEnd] = lines[timeIdx].split("-->").map((s) => s.trim());
    const startSec = parseSrtTimestamp(rawStart);
    const endSec = parseSrtTimestamp(rawEnd);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = lines.slice(timeIdx + 1).join("\n").trim();
    if (!text) continue;
    layers.push(makeDefaultCaptionLayer(text, startSec, endSec - startSec));
  }

  return layers;
}

/**
 * Exports caption text layers into standard .srt format.
 */
export function exportCaptionsToSrt(layers: StudioTextLayer[]): string {
  const sorted = [...layers]
    .filter((l) => l.text.trim().length > 0)
    .sort((a, b) => a.startSec - b.startSec);

  return sorted
    .map((layer, idx) => {
      const start = formatSrtTimestamp(layer.startSec);
      const end = formatSrtTimestamp(layer.startSec + Math.max(0.4, layer.durationSec));
      return `${idx + 1}\n${start} --> ${end}\n${layer.text.trim()}`;
    })
    .join("\n\n");
}

/**
 * Splits a plain script into timed caption blocks evenly distributed across totalDurationSec.
 */
export function autoTimeScriptToCaptions(
  script: string,
  totalDurationSec: number,
  startAtSec = 0,
  maxWordsPerCaption = 5
): StudioTextLayer[] {
  const clean = script.trim();
  if (!clean) return [];

  // Prefer explicit line breaks if the user provided multi-line captions
  const explicitLines = clean
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let chunks: string[] = [];
  if (explicitLines.length >= 2) {
    chunks = explicitLines;
  } else {
    const words = clean.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += maxWordsPerCaption) {
      chunks.push(words.slice(i, i + maxWordsPerCaption).join(" "));
    }
  }

  if (chunks.length === 0) return [];
  const available = Math.max(1.5, totalDurationSec - startAtSec);
  const perChunk = available / chunks.length;

  return chunks.map((text, idx) =>
    makeDefaultCaptionLayer(text, startAtSec + idx * perChunk, Math.max(0.5, perChunk - 0.05))
  );
}
