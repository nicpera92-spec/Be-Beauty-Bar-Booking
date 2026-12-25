import { NextRequest, NextResponse } from "next/server";
import { verifyStaffRequest } from "@/lib/auth";
import { canEditTechnicianPhoto } from "@/lib/technicianPhoto";
import {
  clearTechnicianPhoto,
  findEditableTechnician,
  readPhotoUpload,
  saveTechnicianPhoto,
} from "@/lib/technicianPhotoUpload";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function authorize(req: NextRequest, technicianId: string) {
  const session = await verifyStaffRequest(req);
  if (!session) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  if (!canEditTechnicianPhoto(session, technicianId)) {
    return {
      error: NextResponse.json(
        { error: "You can only change your own photo." },
        { status: 403 }
      ),
    } as const;
  }
  const technician = await findEditableTechnician(technicianId);
  if (!technician) {
    return { error: NextResponse.json({ error: "Technician not found" }, { status: 404 }) } as const;
  }
  return { error: null, session, technician } as const;
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await authorize(req, params.id);
  if (auth.error) return auth.error;

  const upload = await readPhotoUpload(req);
  if (!upload.ok) return upload.response;

  const photo = await saveTechnicianPhoto(params.id, upload.bytes, upload.mimeType);
  return NextResponse.json(photo);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await authorize(req, params.id);
  if (auth.error) return auth.error;

  const photo = await clearTechnicianPhoto(params.id);
  return NextResponse.json(photo);
}
