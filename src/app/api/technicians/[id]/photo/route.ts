import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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

    const body = Uint8Array.from(technician.photoBytes);
    const res = new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": technician.photoMimeType,
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load photo" }, { status: 503 });
  }
}
