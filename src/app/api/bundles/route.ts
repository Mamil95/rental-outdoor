import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";

export async function GET() {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const bundles = await prisma.bundle.findMany({
    where: { isActive: true },
    include: {
      bundleItems: {
        include: {
          item: {
            select: {
              id: true,
              name: true,
              subCategory: true,
              brand: true,
              dailyPrice: true,
              totalStock: true,
              dirtyStock: true,
              damagedStock: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ bundles });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const description = body?.description
      ? String(body.description).trim()
      : null;
    const dailyPrice = Math.round(Number(body?.dailyPrice ?? 0));
    const rawItems: Array<{ itemId: string; qty: number }> = Array.isArray(
      body?.items
    )
      ? body.items
      : [];

    if (!name || dailyPrice < 0 || rawItems.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nama paket, harga paket, dan minimal 1 alat penyusun wajib diisi.",
        },
        { status: 400 }
      );
    }

    // Gabungkan item duplikat jika ada
    const mergedMap = new Map<string, number>();
    for (const entry of rawItems) {
      const qty = Math.round(Number(entry.qty ?? 0));
      if (entry.itemId && qty > 0) {
        mergedMap.set(entry.itemId, (mergedMap.get(entry.itemId) ?? 0) + qty);
      }
    }

    if (mergedMap.size === 0) {
      return NextResponse.json(
        { error: "Isi paket harus memiliki jumlah minimal 1." },
        { status: 400 }
      );
    }

    const bundle = await prisma.bundle.create({
      data: {
        name,
        description,
        dailyPrice,
        bundleItems: {
          create: Array.from(mergedMap.entries()).map(([itemId, qty]) => ({
            itemId,
            qty,
          })),
        },
      },
      include: {
        bundleItems: {
          include: { item: true },
        },
      },
    });

    return NextResponse.json({ bundle }, { status: 201 });
  } catch (error) {
    console.error("Create bundle error:", error);
    return NextResponse.json(
      { error: "Gagal membuat paket bundling." },
      { status: 400 }
    );
  }
}
