import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  technicianPhotoMeta,
  validateTechnicianPhotoBytes,
} from "@/lib/technicianPhoto";

export async function readPhotoUpload(
  req: Request
): Promise<{ ok: true; bytes: Uint8Array; mimeType: string } | { ok: false; response: NextResponse }> {
  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || typeof file === "string") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Please choose a photo to upload." }, { status: 400 }),
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validated = validateTechnicianPhotoBytes(bytes);
  if (!validated.ok) {
    return {
      ok: false,
      response: NextResponse.json({ error: validated.error }, { status: 400 }),
    };
  }

  return { ok: true, bytes, mimeType: validated.mimeType };
}

function toPrismaBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export async function saveTechnicianPhoto(technicianId: string, bytes: Uint8Array, mimeType: string) {
  const updatedAt = new Date();
  const technician = await prisma.technician.update({
    where: { id: technicianId },
    data: {
      photoBytes: toPrismaBytes(bytes),
      photoMimeType: mimeType,
      photoUpdatedAt: updatedAt,
    },
    select: { id: true, photoUpdatedAt: true },
  });
  return technicianPhotoMeta(technician);
}

export async function clearTechnicianPhoto(technicianId: string) {
  const technician = await prisma.technician.update({
    where: { id: technicianId },
    data: {
      photoBytes: null,
      photoMimeType: null,
      photoUpdatedAt: null,
    },
    select: { id: true, photoUpdatedAt: true },
  });
  return technicianPhotoMeta(technician);
}

export async function findEditableTechnician(id: string) {
  return prisma.technician.findFirst({
    where: { id, removedAt: null },
    select: { id: true, name: true, photoUpdatedAt: true, role: true },
  });
}
