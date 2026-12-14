import { NextRequest, NextResponse } from "next/server";
import { ItemPricingType, TransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get("categoryId");
  const subCategory = searchParams.get("subCategory");
  const q = searchParams.get("q")?.trim();
  const includeInactive = searchParams.get("includeInactive") === "true";

  const [items, activeRentedAgg] = await Promise.all([
    prisma.item.findMany({
      where: {
        isActive: includeInactive ? undefined : true,
        categoryId:
          categoryId && categoryId !== "ALL" ? categoryId : undefined,
        subCategory:
          subCategory && subCategory !== "ALL" ? subCategory : undefined,
        OR: q
          ? [
              { name: { contains: q } },
              { sku: { contains: q } },
              { brand: { contains: q } },
              { subCategory: { contains: q } },
            ]
          : undefined,
      },
      include: {
        category: { select: { id: true, name: true, sortOrder: true } },
      },
      orderBy: [
        { category: { sortOrder: "asc" } },
        { subCategory: "asc" },
        { name: "asc" },
      ],
    }),
    prisma.transactionItem.groupBy({
      by: ["itemId"],
      where: {
        pricingTypeSnapshot: { not: ItemPricingType.SALE },
        transaction: {
          status: TransactionStatus.SEDANG_DISEWA,
        },
      },
      _sum: { qty: true },
    }),
  ]);

  const rentedMap = new Map(
    activeRentedAgg.map((r) => [r.itemId, r._sum.qty ?? 0])
  );

  const enriched = items.map((item) => {
    const rentedStock =
      item.pricingType === ItemPricingType.SALE
        ? 0
        : rentedMap.get(item.id) ?? 0;
    const readyStock = Math.max(
      0,
      item.totalStock - item.dirtyStock - item.damagedStock - rentedStock
    );
    return {
      ...item,
      categoryName: item.category.name,
      rentedStock,
      readyStock,
    };
  });

  return NextResponse.json({ items: enriched });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const sku = body?.sku ? String(body.sku).trim() : null;
    const categoryId = String(body?.categoryId ?? "").trim();
    const subCategory = body?.subCategory
      ? String(body.subCategory).trim() || null
      : null;
    const brand = body?.brand ? String(body.brand).trim() || null : null;
    const pricingType: ItemPricingType = Object.values(
      ItemPricingType
    ).includes(body?.pricingType as ItemPricingType)
      ? (body.pricingType as ItemPricingType)
      : ItemPricingType.RENTAL_DURATION;
    const dailyPrice = Number(body?.dailyPrice ?? 0);
    const totalStock = Number(body?.totalStock ?? 0);
    const dirtyStock = Number(body?.dirtyStock ?? 0);
    const damagedStock = Number(
      body?.damagedStock ?? body?.maintenanceStock ?? 0
    );
    const description = body?.description
      ? String(body.description).trim()
      : null;

    if (!name || !categoryId) {
      return NextResponse.json(
        { error: "Nama alat dan kategori wajib diisi." },
        { status: 400 }
      );
    }

    const catExists = await prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!catExists) {
      return NextResponse.json(
        { error: "Kategori yang dipilih tidak ditemukan." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(dailyPrice) || dailyPrice < 0) {
      return NextResponse.json(
        { error: "Harga sewa per 36 jam tidak valid." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(totalStock) || totalStock < 0) {
      return NextResponse.json(
        { error: "Total stok fisik harus berupa bilangan bulat >= 0." },
        { status: 400 }
      );
    }
    if (
      !Number.isInteger(dirtyStock) ||
      dirtyStock < 0 ||
      !Number.isInteger(damagedStock) ||
      damagedStock < 0 ||
      dirtyStock + damagedStock > totalStock
    ) {
      return NextResponse.json(
        {
          error:
            "Jumlah stok belum dicuci + rusak harus >= 0 dan tidak boleh melebihi total stok.",
        },
        { status: 400 }
      );
    }

    const item = await prisma.item.create({
      data: {
        name,
        sku: sku || null,
        categoryId,
        subCategory,
        brand,
        pricingType,
        dailyPrice: Math.round(dailyPrice),
        totalStock,
        dirtyStock,
        damagedStock,
        description,
      },
      include: { category: true },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("Create item error:", error);
    return NextResponse.json(
      { error: "Gagal menambah alat. Pastikan kode SKU belum digunakan." },
      { status: 400 }
    );
  }
}
