import { NextRequest, NextResponse } from "next/server";
import {
  GuaranteeType,
  ItemPricingType,
  PaymentStatus,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { calculateRentalPeriods, normalizeWhatsapp } from "@/lib/format";
import { validateAndLockStockInTx } from "@/lib/availability";

function generateInvoiceCode(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
    now.getDate()
  )}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-${datePart}-${rand}`;
}

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const filter = searchParams.get("filter");
  const q = searchParams.get("q")?.trim();

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  let whereFilter: Record<string, unknown> = {};

  if (
    status &&
    status !== "ALL" &&
    Object.values(TransactionStatus).includes(status as TransactionStatus)
  ) {
    whereFilter.status = status as TransactionStatus;
  }

  if (filter === "pickup_today") {
    whereFilter = {
      status: TransactionStatus.BOOKING,
      pickupAt: { gte: startOfToday, lte: endOfToday },
    };
  } else if (filter === "return_today") {
    whereFilter = {
      status: TransactionStatus.SEDANG_DISEWA,
      returnAt: { gte: now, lte: endOfToday },
    };
  } else if (filter === "overdue") {
    whereFilter = {
      status: TransactionStatus.SEDANG_DISEWA,
      returnAt: { lt: now },
    };
  }

  if (q) {
    whereFilter.OR = [
      { invoiceCode: { contains: q } },
      { renterName: { contains: q } },
      { customer: { name: { contains: q } } },
      { customer: { whatsapp: { contains: normalizeWhatsapp(q) || q } } },
    ];
  }

  const transactions = await prisma.transaction.findMany({
    where: whereFilter,
    include: {
      customer: {
        select: { id: true, name: true, whatsapp: true, flag: true },
      },
      items: {
        select: {
          id: true,
          itemNameSnapshot: true,
          subCategorySnapshot: true,
          brandSnapshot: true,
          qty: true,
          transactionBundleId: true,
        },
      },
      bundles: {
        select: {
          id: true,
          bundleNameSnapshot: true,
          qty: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
    take: 100,
  });

  return NextResponse.json({ transactions });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();

    const pickupAt = new Date(body?.pickupAt);
    const returnAt = new Date(body?.returnAt);
    if (
      Number.isNaN(pickupAt.getTime()) ||
      Number.isNaN(returnAt.getTime()) ||
      returnAt <= pickupAt
    ) {
      return NextResponse.json(
        { error: "Tanggal ambil dan kembali tidak valid." },
        { status: 400 }
      );
    }

    const computed = calculateRentalPeriods(pickupAt, returnAt);
    const durationHours = computed.durationHours;
    const durationDays =
      Number.isInteger(body?.periods) && body.periods >= 1
        ? Number(body.periods)
        : computed.periods;
    const priceMultiplier =
      typeof body?.priceMultiplier === "number" &&
      Number.isFinite(body.priceMultiplier) &&
      body.priceMultiplier > 0
        ? body.priceMultiplier
        : 1 + (durationDays - 1) * 0.5;

    const customerName = String(body?.customerName ?? "").trim();
    const customerWhatsapp = normalizeWhatsapp(
      String(body?.customerWhatsapp ?? "")
    );
    if (!customerName || customerWhatsapp.length < 9) {
      return NextResponse.json(
        { error: "Nama lengkap dan nomor WhatsApp valid wajib diisi." },
        { status: 400 }
      );
    }

    const guaranteeType = body?.guaranteeType as GuaranteeType;
    if (!Object.values(GuaranteeType).includes(guaranteeType)) {
      return NextResponse.json(
        { error: "Jenis jaminan wajib dipilih." },
        { status: 400 }
      );
    }

    const initialStatus: TransactionStatus =
      body?.status === TransactionStatus.SEDANG_DISEWA
        ? TransactionStatus.SEDANG_DISEWA
        : TransactionStatus.BOOKING;

    const paymentStatus: PaymentStatus =
      body?.paymentStatus === PaymentStatus.LUNAS
        ? PaymentStatus.LUNAS
        : PaymentStatus.DP;

    const discountAmount = Math.max(
      0,
      Math.round(Number(body?.discountAmount ?? 0))
    );

    const cartItems: Array<{ itemId: string; qty: number }> = Array.isArray(
      body?.items
    )
      ? body.items.filter(
          (i: { itemId: string; qty: number }) => i.itemId && i.qty > 0
        )
      : [];

    const cartBundles: Array<{ bundleId: string; qty: number }> = Array.isArray(
      body?.bundles
    )
      ? body.bundles.filter(
          (b: { bundleId: string; qty: number }) => b.bundleId && b.qty > 0
        )
      : [];

    if (cartItems.length === 0 && cartBundles.length === 0) {
      return NextResponse.json(
        { error: "Keranjang sewa kosong. Pilih minimal 1 alat atau paket." },
        { status: 400 }
      );
    }

    // 1. Ambil master data & cari/buat pelanggan murni berbasis nomor WA DI LUAR interactive transaction
    const itemIds = cartItems.map((i) => i.itemId);
    const bundleIds = cartBundles.map((b) => b.bundleId);

    const [dbItems, dbBundles, existingCustomer] = await Promise.all([
      itemIds.length > 0
        ? prisma.item.findMany({ where: { id: { in: itemIds }, isActive: true } })
        : Promise.resolve([]),
      bundleIds.length > 0
        ? prisma.bundle.findMany({
            where: { id: { in: bundleIds }, isActive: true },
            include: { bundleItems: { include: { item: true } } },
          })
        : Promise.resolve([]),
      prisma.customer.findUnique({
        where: { whatsapp: customerWhatsapp },
      }),
    ]);

    const customer =
      existingCustomer ??
      (await prisma.customer.upsert({
        where: { whatsapp: customerWhatsapp },
        update: {},
        create: { name: customerName, whatsapp: customerWhatsapp },
      }));

    const dbItemMap = new Map(dbItems.map((i) => [i.id, i]));
    const dbBundleMap = new Map(dbBundles.map((b) => [b.id, b]));

    const requiredByItemId = new Map<string, number>();

    for (const ci of cartItems) {
      const item = dbItemMap.get(ci.itemId);
      if (!item) {
        return NextResponse.json(
          { error: "Alat yang dipilih tidak valid." },
          { status: 400 }
        );
      }
      const qty = Math.round(ci.qty);
      requiredByItemId.set(
        ci.itemId,
        (requiredByItemId.get(ci.itemId) ?? 0) + qty
      );
    }

    for (const cb of cartBundles) {
      const bundle = dbBundleMap.get(cb.bundleId);
      if (!bundle) {
        return NextResponse.json(
          { error: "Paket bundling yang dipilih tidak valid." },
          { status: 400 }
        );
      }
      const bundleQty = Math.round(cb.qty);
      for (const bi of bundle.bundleItems) {
        requiredByItemId.set(
          bi.itemId,
          (requiredByItemId.get(bi.itemId) ?? 0) + bi.qty * bundleQty
        );
      }
    }

    let rentalSubtotal = 0;

    const standaloneItemsData = cartItems.map((ci) => {
      const item = dbItemMap.get(ci.itemId)!;
      const qty = Math.round(ci.qty);
      const effectiveMultiplier =
        item.pricingType === ItemPricingType.RENTAL_DURATION
          ? priceMultiplier
          : 1;
      const subtotal = Math.round(item.dailyPrice * qty * effectiveMultiplier);
      rentalSubtotal += subtotal;
      return {
        itemId: item.id,
        itemNameSnapshot: item.name,
        subCategorySnapshot: item.subCategory,
        brandSnapshot: item.brand,
        pricingTypeSnapshot: item.pricingType,
        dailyPriceSnapshot: item.dailyPrice,
        qty,
        subtotal,
      };
    });

    const bundlesData = cartBundles.map((cb) => {
      const bundle = dbBundleMap.get(cb.bundleId)!;
      const qty = Math.round(cb.qty);
      const subtotal = Math.round(bundle.dailyPrice * qty * priceMultiplier);
      rentalSubtotal += subtotal;
      return {
        bundle,
        qty,
        subtotal,
      };
    });

    const totalAmount = Math.max(0, rentalSubtotal - discountAmount);
    const rawDp = Math.max(0, Math.round(Number(body?.dpAmount ?? 0)));
    const dpAmount =
      paymentStatus === PaymentStatus.LUNAS
        ? totalAmount
        : Math.min(rawDp, totalAmount);

    const finalPaymentStatus =
      dpAmount >= totalAmount && totalAmount > 0
        ? PaymentStatus.LUNAS
        : paymentStatus;

    // 2. Jalankan lock stok + insert transaksi dalam interactive transaction dengan timeout longgar untuk TiDB Serverless
    const createdTxId = await prisma.$transaction(
      async (tx) => {
        await validateAndLockStockInTx(tx, {
          pickupAt,
          returnAt,
          requiredByItemId,
        });

        const transaction = await tx.transaction.create({
          data: {
            invoiceCode: generateInvoiceCode(),
            customerId: customer.id,
            renterName: customerName,
            createdById: session.userId,
            pickupAt,
            returnAt,
            durationHours,
            durationDays,
            priceMultiplier,
            guaranteeType,
            guaranteeNote: body?.guaranteeNote
              ? String(body.guaranteeNote).trim()
              : null,
            status: initialStatus,
            paymentStatus: finalPaymentStatus,
            rentalSubtotal,
            dpAmount,
            paidAmount: dpAmount,
            discountAmount,
            totalAmount,
            notes: body?.notes ? String(body.notes).trim() : null,
            items: {
              create: standaloneItemsData,
            },
          },
          select: { id: true },
        });

        for (const bd of bundlesData) {
          const txBundle = await tx.transactionBundle.create({
            data: {
              transactionId: transaction.id,
              bundleId: bd.bundle.id,
              bundleNameSnapshot: bd.bundle.name,
              dailyPriceSnapshot: bd.bundle.dailyPrice,
              qty: bd.qty,
              subtotal: bd.subtotal,
            },
            select: { id: true },
          });

          await tx.transactionItem.createMany({
            data: bd.bundle.bundleItems.map((bi) => ({
              transactionId: transaction.id,
              itemId: bi.itemId,
              transactionBundleId: txBundle.id,
              itemNameSnapshot: bi.item.name,
              subCategorySnapshot: bi.item.subCategory,
              brandSnapshot: bi.item.brand,
              pricingTypeSnapshot: bi.item.pricingType,
              dailyPriceSnapshot: bi.item.dailyPrice,
              qty: bi.qty * bd.qty,
              subtotal: 0,
            })),
          });
        }

        return transaction.id;
      },
      {
        maxWait: 10000,
        timeout: 25000,
      }
    );

    const createdTx = await prisma.transaction.findUnique({
      where: { id: createdTxId },
      include: {
        customer: true,
        items: true,
        bundles: true,
      },
    });

    return NextResponse.json({ transaction: createdTx }, { status: 201 });
  } catch (error) {
    console.error("Create transaction error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal membuat transaksi sewa.",
      },
      { status: 400 }
    );
  }
}
