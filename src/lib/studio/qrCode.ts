/**
 * Pure, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1–6).
 * Fast (<1ms), completely offline, and used to render scannable booking QR codes on Studio end cards.
 */

export type QrMatrix = {
  version: number;
  size: number;
  modules: boolean[][];
};

type VersionSpec = {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignmentCenters: number[];
};

// ISO/IEC 18004 Level M (15% error correction) for Versions 1–6 (up to 106 UTF-8 bytes)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: 1, alignmentCenters: [] },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignmentCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignmentCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignmentCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: 2, alignmentCenters: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: 4, alignmentCenters: [6, 34] },
];

// GF(256) tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1];
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function computeFormatBitsLevelM(maskPattern: number): number {
  // ECC Level M indicator = 00
  const data = (0b00 << 3) | (maskPattern & 0x7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function computePenalty(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row or column
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) dark++;
    }
  }
  const pct = (dark * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

function encodeDataBytes(utf8: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit length (valid for Versions 1–9)
  pushBits(0b0100, 4);
  pushBits(utf8.length, 8);
  for (let i = 0; i < utf8.length; i++) {
    pushBits(utf8[i], 8);
  }

  const maxBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zero bits)
  for (let i = 0; i < 4 && bits.length < maxBits; i++) {
    bits.push(0);
  }
  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(spec.dataCodewords);
  const dataByteLen = bits.length / 8;
  for (let i = 0; i < dataByteLen; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bits[i * 8 + j];
    }
    codewords[i] = b;
  }

  // Pad codewords alternating 0xEC, 0x11
  for (let i = dataByteLen; i < spec.dataCodewords; i++) {
    codewords[i] = (i - dataByteLen) % 2 === 0 ? 0xec : 0x11;
  }

  // Split into equal blocks (all Versions 1–6 Level M have evenly divisible block sizes)
  const blockSize = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = codewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const out = new Uint8Array(spec.dataCodewords + spec.blocks * spec.ecPerBlock);
  let pos = 0;
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      out[pos++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      out[pos++] = ecBlocks[b][i];
    }
  }
  return out;
}

function buildBaseFunctionGrid(spec: VersionSpec): {
  modules: boolean[][];
  isFunc: boolean[][];
} {
  const n = spec.size;
  const modules: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFunc: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(r, c, inBox && (inBorder || inCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2–6)
  for (const cr of spec.alignmentCenters) {
    for (const cc of spec.alignmentCenters) {
      if (isFunc[cr][cc]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info cells (written after mask selection)
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) isFunc[8][i] = true;
    if (!isFunc[i][8]) isFunc[i][8] = true;
  }
  for (let i = n - 8; i < n; i++) {
    isFunc[8][i] = true;
    isFunc[i][8] = true;
  }

  // Dark module
  setFunc(n - 8, 8, true);

  return { modules, isFunc };
}

function writeFormatInfo(modules: boolean[][], maskPattern: number): void {
  const n = modules.length;
  const bits = computeFormatBitsLevelM(maskPattern);
  const bit = (idx: number) => ((bits >> idx) & 1) === 1;

  // Copy 1 (top-left)
  for (let i = 0; i <= 5; i++) modules[8][i] = bit(14 - i);
  modules[8][7] = bit(8);
  modules[8][8] = bit(7);
  modules[7][8] = bit(6);
  for (let i = 0; i <= 5; i++) modules[5 - i][8] = bit(5 - i);

  // Copy 2 (bottom-left + top-right)
  for (let i = 0; i < 7; i++) modules[n - 1 - i][8] = bit(14 - i);
  for (let i = 0; i < 8; i++) modules[8][n - 8 + i] = bit(7 - i);
}

/**
 * Normalizes a salon booking URL (e.g. "bbbar.co.uk" -> "https://bbbar.co.uk/book")
 * so phone cameras immediately recognize it as a clickable booking link.
 */
export function normalizeBookingUrlForQr(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "https://bbbar.co.uk/book";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/^\/+/, "");
  if (cleaned.includes("/")) return `https://${cleaned}`;
  return `https://${cleaned}/book`;
}

/**
 * Encodes UTF-8 text (up to 106 bytes) into an ISO/IEC 18004 QR Code matrix (ECC Level M).
 */
export function generateQrMatrix(text: string): QrMatrix {
  const encoder = new TextEncoder();
  let utf8 = encoder.encode(text || "https://bbbar.co.uk/book");
  const maxBytes = VERSION_SPECS[VERSION_SPECS.length - 1].dataCodewords - 2;
  if (utf8.length > maxBytes) {
    utf8 = utf8.slice(0, maxBytes);
  }

  // Pick smallest version whose byte-mode payload (4 mode + 8 len + 8*N) fits
  const spec =
    VERSION_SPECS.find((s) => utf8.length <= s.dataCodewords - 2) ??
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const codewords = encodeDataBytes(utf8, spec);
  const { modules: baseModules, isFunc } = buildBaseFunctionGrid(spec);
  const n = spec.size;

  // Place data bits in zigzag column pairs (right to left, skipping vertical timing col 6)
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let rightCol = n - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = rightCol - offset;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          const byte = codewords[bitIndex >> 3];
          dark = ((byte >> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        baseModules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and select lowest penalty
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : maskCondition(mask, r, c) ? !val : val))
    );
    writeFormatInfo(candidate, mask);
    const pen = computePenalty(candidate);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  // Ensure format info is written for winning mask
  writeFormatInfo(bestModules, bestMask);

  return {
    version: spec.version,
    size: n,
    modules: bestModules,
  };
}

// Simple LRU cache keyed by URL string so 30/60fps canvas rendering does zero repeat work
const qrCache = new Map<string, QrMatrix>();

export function getCachedQrMatrix(text: string): QrMatrix {
  const existing = qrCache.get(text);
  if (existing) return existing;
  const matrix = generateQrMatrix(text);
  if (qrCache.size > 32) {
    const firstKey = qrCache.keys().next().value;
    if (firstKey !== undefined) qrCache.delete(firstKey);
  }
  qrCache.set(text, matrix);
  return matrix;
}

/**
 * Draws a scannable QR code with crisp quiet zone onto a 2D canvas.
 */
export function drawQrCodeOnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  opts?: {
    fgColor?: string;
    bgColor?: string;
    borderRadius?: number;
    quietModules?: number;
  }
): void {
  const matrix = getCachedQrMatrix(text);
  const fg = opts?.fgColor ?? "#0b1220";
  const bg = opts?.bgColor ?? "#ffffff";
  const quiet = opts?.quietModules ?? 3;
  const radius = opts?.borderRadius ?? Math.round(boxSize * 0.08);
  const totalModules = matrix.size + quiet * 2;
  const cell = boxSize / totalModules;

  ctx.save();
  // Crisp white rounded card background (mandatory quiet zone for reliable scanning)
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + boxSize, y, x + boxSize, y + boxSize, radius);
  ctx.arcTo(x + boxSize, y + boxSize, x, y + boxSize, radius);
  ctx.arcTo(x, y + boxSize, x, y, radius);
  ctx.arcTo(x, y, x + boxSize, y, radius);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.fillStyle = fg;
  // Slightly overlap adjacent dark modules by 0.25px to eliminate anti-alias hairlines
  const overlap = Math.min(0.35, cell * 0.06);
  for (let r = 0; r < matrix.size; r++) {
    const row = matrix.modules[r];
    for (let c = 0; c < matrix.size; c++) {
      if (!row[c]) continue;
      const mx = x + (quiet + c) * cell;
      const my = y + (quiet + r) * cell;
      ctx.fillRect(mx, my, cell + overlap, cell + overlap);
    }
  }
  ctx.restore();
}
