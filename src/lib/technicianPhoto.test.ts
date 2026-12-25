import {
  canEditTechnicianPhoto,
  detectPhotoMime,
  normalizeStoredPhotoBytes,
  technicianPhotoMeta,
  technicianPhotoPublicPath,
  validateTechnicianPhotoBytes,
} from "./technicianPhoto";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

assert(detectPhotoMime(jpeg) === "image/jpeg", "jpeg magic bytes");
assert(detectPhotoMime(png) === "image/png", "png magic bytes");
assert(detectPhotoMime(webp) === "image/webp", "webp magic bytes");
assert(detectPhotoMime(svg) === null, "svg is rejected");
assert(detectPhotoMime(Uint8Array.from([0x00, 0x01])) === null, "short unknown bytes rejected");

assert(validateTechnicianPhotoBytes(jpeg).ok === true, "valid jpeg accepted");
assert(validateTechnicianPhotoBytes(new Uint8Array()).ok === false, "empty upload rejected");
assert(validateTechnicianPhotoBytes(svg).ok === false, "svg upload rejected");
const tooBig = new Uint8Array(400_001);
tooBig[0] = 0xff;
tooBig[1] = 0xd8;
tooBig[2] = 0xff;
assert(validateTechnicianPhotoBytes(tooBig).ok === false, "oversize photo rejected");

assert(
  canEditTechnicianPhoto({ role: "master" }, "tech-a") === true,
  "owner can edit any technician photo"
);
assert(
  canEditTechnicianPhoto({ role: "technician", technicianId: "tech-a" }, "tech-a") === true,
  "technician can edit own photo"
);
assert(
  canEditTechnicianPhoto({ role: "technician", technicianId: "tech-a" }, "tech-b") === false,
  "technician cannot edit someone else's photo"
);
assert(canEditTechnicianPhoto(null, "tech-a") === false, "logged-out user cannot edit");

const url = technicianPhotoPublicPath("abc", new Date("2026-12-25T00:00:00.000Z"));
assert(Boolean(url?.includes("/api/technicians/abc/photo?v=")), "public photo url includes cache buster");
assert(Boolean(url?.includes("&f=2")), "public photo url skips the broken cached image format");

const jpegBase64 = Buffer.from(jpeg).toString("base64");
const fromBase64 = normalizeStoredPhotoBytes(jpegBase64);
assert(Boolean(fromBase64 && detectPhotoMime(fromBase64) === "image/jpeg"), "base64 string from Prisma is decoded");
const fromAsciiBytes = normalizeStoredPhotoBytes(Uint8Array.from(Buffer.from(jpegBase64, "utf8")));
assert(
  Boolean(fromAsciiBytes && detectPhotoMime(fromAsciiBytes) === "image/jpeg"),
  "base64 stored as ascii bytes is decoded"
);
const fromRaw = normalizeStoredPhotoBytes(jpeg);
assert(Boolean(fromRaw && detectPhotoMime(fromRaw) === "image/jpeg"), "raw jpeg bytes stay unchanged");
assert(normalizeStoredPhotoBytes(null) === null, "missing photo bytes stay empty");
assert(technicianPhotoPublicPath("abc", null) === null, "no photo means no url");
assert(technicianPhotoMeta({ id: "abc", photoUpdatedAt: null }).hasPhoto === false, "meta without photo");
assert(
  technicianPhotoMeta({ id: "abc", photoUpdatedAt: "2026-12-25T00:00:00.000Z" }).hasPhoto === true,
  "meta with photo"
);

console.log("technicianPhoto tests passed");
