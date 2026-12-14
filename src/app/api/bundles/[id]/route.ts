import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.bundle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Paket tidak ditemukan." },
        { status: 404 }
      );
    }

    const rawItems: Array<{ itemId: string; qty: number }> | undefined =
      Array.isArray(body?.items) ? body.items : undefined;

    const updated = await prisma.$transaction(
      async (tx) => {
        if (rawItems) {
          await tx.bundleItem.deleteMany({ where: { bundleId: id } });
          const mergedMap = new Map<string, number>();
          for (const entry of rawItems) {
            const qty = Math.round(Number(entry.qty ?? 0));
            if (entry.itemId && qty > 0) {
              mergedMap.set(
                entry.itemId,
                (mergedMap.get(entry.itemId) ?? 0) + qty
              );
            }
          }
          if (mergedMap.size === 0) {
            throw new Error("Paket wajib berisi minimal 1 alat.");
          }
          await tx.bundleItem.createMany({
            data: Array.from(mergedMap.entries()).map(([itemId, qty]) => ({
              bundleId: id,
              itemId,
              qty,
            })),
          });
        }

        return tx.bundle.update({
          where: { id },
          data: {
            name:
              body.name !== undefined ? String(body.name).trim() : existing.name,
            description:
              body.description !== undefined
                ? String(body.description).trim() || null
                : existing.description,
            dailyPrice:
              body.dailyPrice !== undefined
                ? Math.max(0, Math.round(Number(body.dailyPrice)))
                : existing.dailyPrice,
            isActive:
              body.isActive !== undefined
                ? Boolean(body.isActive)
                : existing.isActive,
          },
          include: {
            bundleItems: { include: { item: true } },
          },
        });
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return NextResponse.json({ bundle: updated });
  } catch (error) {
    console.error("Update bundle error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui paket bundling.",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const usageCount = await prisma.transactionBundle.count({
      where: { bundleId: id },
    });

    if (usageCount > 0) {
      await prisma.bundle.update({
        where: { id },
        data: { isActive: false },
      });
      return NextResponse.json({ archived: true });
    }

    await prisma.bundle.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Delete bundle error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus paket." },
      { status: 400 }
    );
  }
}
