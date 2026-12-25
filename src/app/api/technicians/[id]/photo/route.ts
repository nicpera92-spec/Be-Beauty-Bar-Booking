import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { detectPhotoMime, normalizeStoredPhotoBytes } from "@/lib/technicianPhoto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const technician = await prisma.technician.findFirst({
      where: { id: params.id, removedAt: null },
      select: { photoBytes: true, photoMimeType: true, photoUpdatedAt: true },
    });

    if (!technician?.photoBytes || !technician.photoMimeType || !technician.photoUpdatedAt) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    const body = normalizeStoredPhotoBytes(technician.photoBytes);
    const mimeType = body ? detectPhotoMime(body) : null;
    if (!body || !mimeType) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    const res = new NextResponse(Buffer.from(body), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load photo" }, { status: 503 });
  }
}
