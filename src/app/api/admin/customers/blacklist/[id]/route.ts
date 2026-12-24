import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMaster, verifyAdminRequest } from "@/lib/auth";
import { removeBlacklistEntry } from "@/lib/customerBlacklist";

export const dynamic = "force-dynamic";

/** Owner: allow this customer to book online again. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const staff = await verifyAdminRequest(req);
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const master = await requireMaster(req);
  if (!master) {
    return NextResponse.json({ error: "Only the owner can manage the blacklist" }, { status: 403 });
  }

  const id = params.id?.trim();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const existing = await prisma.customerBlacklist.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await removeBlacklistEntry(id);
  return NextResponse.json({ ok: true });
}
