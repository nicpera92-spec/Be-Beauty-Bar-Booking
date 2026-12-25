/** Profile photos shown on the public booking technician list. */

export const TECHNICIAN_PHOTO_MAX_BYTES = 400_000;
export const TECHNICIAN_PHOTO_MAX_EDGE = 640;
export const TECHNICIAN_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/*";

export type DetectedPhotoType = "image/jpeg" | "image/png" | "image/webp";

export type StaffPhotoSession = {
  role: "master" | "technician";
  technicianId?: string;
};

/** JPEG, PNG or WebP from the file header. Other types (including SVG) are rejected. */
export function detectPhotoMime(bytes: Uint8Array): DetectedPhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function validateTechnicianPhotoBytes(
  bytes: Uint8Array
): { ok: true; mimeType: DetectedPhotoType } | { ok: false; error: string } {
  if (bytes.length === 0) {
    return { ok: false, error: "Please choose a photo to upload." };
  }
  if (bytes.length > TECHNICIAN_PHOTO_MAX_BYTES) {
    return { ok: false, error: "That photo is too large. Please choose a smaller picture." };
  }
  const mimeType = detectPhotoMime(bytes);
  if (!mimeType) {
    return { ok: false, error: "Please use a JPG, PNG or WebP photo." };
  }
  return { ok: true, mimeType };
}

/** Owner can change any technician photo. A technician can only change their own. */
export function canEditTechnicianPhoto(
  session: StaffPhotoSession | null | undefined,
  technicianId: string
): boolean {
  if (!session || !technicianId) return false;
  if (session.role === "master") return true;
  return session.role === "technician" && session.technicianId === technicianId;
}

/** Bump when the photo response format changes, so cached broken images are skipped. */
export const TECHNICIAN_PHOTO_URL_VERSION = "2";

export function technicianPhotoPublicPath(
  technicianId: string,
  photoUpdatedAt?: Date | string | null
): string | null {
  if (!technicianId || !photoUpdatedAt) return null;
  const version =
    photoUpdatedAt instanceof Date
      ? String(photoUpdatedAt.getTime())
      : String(new Date(photoUpdatedAt).getTime() || photoUpdatedAt);
  return `/api/technicians/${encodeURIComponent(technicianId)}/photo?v=${encodeURIComponent(version)}&f=${TECHNICIAN_PHOTO_URL_VERSION}`;
}

/**
 * Prisma Postgres can return Bytes as a base64 string. Serving that string as
 * image/jpeg makes the browser fail and the booking card fall back to a letter.
 */
export function normalizeStoredPhotoBytes(value: unknown): Uint8Array | null {
  const raw = bytesFromStoredPhoto(value);
  if (!raw || raw.length === 0) return null;
  if (detectPhotoMime(raw)) return raw;

  const asText = new TextDecoder().decode(raw).trim();
  const base64 = asText.replace(/^data:[^;]+;base64,/i, "");
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64) || base64.length < 4) return raw;
  const decoded = Uint8Array.from(Buffer.from(base64, "base64"));
  return detectPhotoMime(decoded) ? decoded : raw;
}

function bytesFromStoredPhoto(value: unknown): Uint8Array | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim().replace(/^data:[^;]+;base64,/i, "");
    if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed) && trimmed.length >= 4) {
      const decoded = Uint8Array.from(Buffer.from(trimmed, "base64"));
      if (detectPhotoMime(decoded)) return decoded;
    }
    return Uint8Array.from(Buffer.from(value, "latin1"));
  }
  if (value instanceof Uint8Array) return value;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
    return new Uint8Array(value);
  }
  if (Array.isArray(value) && value.every((n) => typeof n === "number")) {
    return Uint8Array.from(value);
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray((value as { data: unknown }).data)
  ) {
    return Uint8Array.from((value as { data: number[] }).data);
  }
  return null;
}

export function technicianPhotoMeta(tech: {
  id: string;
  photoUpdatedAt?: Date | string | null;
}): { hasPhoto: boolean; photoUrl: string | null } {
  const photoUrl = technicianPhotoPublicPath(tech.id, tech.photoUpdatedAt ?? null);
  return { hasPhoto: Boolean(photoUrl), photoUrl };
}
