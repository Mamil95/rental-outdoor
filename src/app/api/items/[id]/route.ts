import { NextRequest, NextResponse } from "next/server";
import { ItemPricingType } from "@prisma/client";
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

    const existing = await prisma.item.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Alat tidak ditemukan." },
        { status: 404 }
      );
    }

    const nextTotal =
      body.totalStock !== undefined
        ? Number(body.totalStock)
        : existing.totalStock;
    const nextDirty =
      body.dirtyStock !== undefined
        ? Number(body.dirtyStock)
        : existing.dirtyStock;
    const nextDamaged =
      body.damagedStock !== undefined
        ? Number(body.damagedStock)
        : existing.damagedStock;

    if (!Number.isInteger(nextTotal) || nextTotal < 0) {
      return NextResponse.json(
        { error: "Total stok tidak valid." },
        { status: 400 }
      );
    }
    if (
      !Number.isInteger(nextDirty) ||
      nextDirty < 0 ||
      !Number.isInteger(nextDamaged) ||
      nextDamaged < 0 ||
      nextDirty + nextDamaged > nextTotal
    ) {
      return NextResponse.json(
        {
          error:
            "Stok belum dicuci + rusak harus >= 0 dan tidak boleh melebihi total stok.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.item.update({
      where: { id },
      data: {
        name:
          body.name !== undefined ? String(body.name).trim() : existing.name,
        sku:
          body.sku !== undefined
            ? String(body.sku).trim() || null
            : existing.sku,
        categoryId:
          body.categoryId !== undefined
            ? String(body.categoryId).trim()
            : existing.categoryId,
        subCategory:
          body.subCategory !== undefined
            ? String(body.subCategory).trim() || null
            : existing.subCategory,
        brand:
          body.brand !== undefined
            ? String(body.brand).trim() || null
            : existing.brand,
        pricingType:
          body.pricingType !== undefined &&
          Object.values(ItemPricingType).includes(
            body.pricingType as ItemPricingType
          )
            ? (body.pricingType as ItemPricingType)
            : existing.pricingType,
        dailyPrice:
          body.dailyPrice !== undefined
            ? Math.max(0, Math.round(Number(body.dailyPrice)))
            : existing.dailyPrice,
        totalStock: nextTotal,
        dirtyStock: nextDirty,
        damagedStock: nextDamaged,
        description:
          body.description !== undefined
            ? String(body.description).trim() || null
            : existing.description,
        isActive:
          body.isActive !== undefined
            ? Boolean(body.isActive)
            : existing.isActive,
      },
      include: { category: true },
    });

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error("Update item error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data alat." },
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
    const txUsage = await prisma.transactionItem.count({
      where: { itemId: id },
    });

    if (txUsage > 0) {
      await prisma.item.update({
        where: { id },
        data: { isActive: false },
      });
      return NextResponse.json({
        archived: true,
        message: "Alat diarsipkan karena sudah memiliki riwayat transaksi.",
      });
    }

    await prisma.bundleItem.deleteMany({ where: { itemId: id } });
    await prisma.item.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Delete item error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus alat." },
      { status: 400 }
    );
  }
}
