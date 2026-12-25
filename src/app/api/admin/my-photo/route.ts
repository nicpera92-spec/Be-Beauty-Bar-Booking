import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyStaffRequest } from "@/lib/auth";
import { technicianPhotoMeta } from "@/lib/technicianPhoto";
import {
  clearTechnicianPhoto,
  findEditableTechnician,
  readPhotoUpload,
  saveTechnicianPhoto,
} from "@/lib/technicianPhotoUpload";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function ownTechnician(req: NextRequest) {
  const session = await verifyStaffRequest(req);
  if (!session) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  if (!session.technicianId) {
    return {
      error: NextResponse.json(
        { error: "No technician profile linked to this login" },
        { status: 403 }
      ),
    } as const;
  }
  const technician = await findEditableTechnician(session.technicianId);
  if (!technician) {
    return { error: NextResponse.json({ error: "Technician not found" }, { status: 404 }) } as const;
  }
  return { error: null, session, technician } as const;
}

export async function GET(req: NextRequest) {
  const auth = await ownTechnician(req);
  if (auth.error) return auth.error;

  const tech = await prisma.technician.findUnique({
    where: { id: auth.technician.id },
    select: { id: true, name: true, photoUpdatedAt: true },
  });
  if (!tech) {
    return NextResponse.json({ error: "Technician not found" }, { status: 404 });
  }

  return NextResponse.json({
    technicianId: tech.id,
    name: tech.name,
    ...technicianPhotoMeta(tech),
  });
}

export async function POST(req: NextRequest) {
  const auth = await ownTechnician(req);
  if (auth.error) return auth.error;

  const upload = await readPhotoUpload(req);
  if (!upload.ok) return upload.response;

  const photo = await saveTechnicianPhoto(auth.technician.id, upload.bytes, upload.mimeType);
  return NextResponse.json({
    technicianId: auth.technician.id,
    name: auth.technician.name,
    ...photo,
  });
}

export async function DELETE(req: NextRequest) {
  const auth = await ownTechnician(req);
  if (auth.error) return auth.error;

  const photo = await clearTechnicianPhoto(auth.technician.id);
  return NextResponse.json({
    technicianId: auth.technician.id,
    name: auth.technician.name,
    ...photo,
  });
}
