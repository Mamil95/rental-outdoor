import { NextRequest, NextResponse } from "next/server";
import { TransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { derivePaymentInfo } from "@/lib/format";
import { getWibMonthRange } from "@/lib/reports";

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const { month, year, startUtc, endExclusiveUtc } = getWibMonthRange(
    searchParams.get("month"),
    searchParams.get("year")
  );

  // Filter transaksi berdasarkan tanggal ambil alat (pickupAt) dalam zona WIB
  const [transactions, expenses] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: { not: TransactionStatus.DIBATALKAN },
        pickupAt: { gte: startUtc, lt: endExclusiveUtc },
      },
      include: {
        customer: {
          select: { id: true, name: true, whatsapp: true, flag: true },
        },
        bundles: {
          select: {
            id: true,
            bundleId: true,
            bundleNameSnapshot: true,
            qty: true,
            subtotal: true,
          },
        },
        items: {
          select: {
            id: true,
            itemId: true,
            itemNameSnapshot: true,
            subCategorySnapshot: true,
            brandSnapshot: true,
            dailyPriceSnapshot: true,
            qty: true,
            subtotal: true,
            transactionBundleId: true,
            item: {
              select: {
                category: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: [{ pickupAt: "asc" }, { createdAt: "asc" }],
    }),
    prisma.expense.findMany({
      where: {
        expenseDate: { gte: startUtc, lt: endExclusiveUtc },
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  let totalRevenue = 0;
  let totalPaid = 0;
  let totalReceivable = 0;
  let totalLateFee = 0;
  let totalDamageFee = 0;
  let totalCleaningFee = 0;
  let totalDiscount = 0;

  const itemRankingMap = new Map<
    string,
    {
      itemId: string;
      itemName: string;
      categoryName: string;
      brand: string | null;
      subCategory: string | null;
      txIds: Set<string>;
      totalUnits: number;
      estimatedRevenue: number;
    }
  >();

  const formattedTransactions = transactions.map((tx) => {
    const penaltyAmount = tx.lateFee + tx.damageFee + tx.cleaningFee;
    const remainingAmount = Math.max(0, tx.totalAmount - tx.paidAmount);
    const paymentInfo = derivePaymentInfo(tx.paidAmount, tx.totalAmount);

    totalRevenue += tx.totalAmount;
    totalPaid += tx.paidAmount;
    totalReceivable += remainingAmount;
    totalLateFee += tx.lateFee;
    totalDamageFee += tx.damageFee;
    totalCleaningFee += tx.cleaningFee;
    totalDiscount += tx.discountAmount;

    // Hitung porsi bobot harga tiap item dalam paket agar estimasi omzet per alat akurat
    const bundleMap = new Map(tx.bundles.map((b) => [b.id, b]));
    const bundleWeightTotals = new Map<string, number>();

    for (const ti of tx.items) {
      if (ti.transactionBundleId) {
        const w = Math.max(0, ti.dailyPriceSnapshot * ti.qty);
        bundleWeightTotals.set(
          ti.transactionBundleId,
          (bundleWeightTotals.get(ti.transactionBundleId) ?? 0) + w
        );
      }
    }

    for (const ti of tx.items) {
      let itemRev = ti.subtotal;
      if (ti.transactionBundleId) {
        const parentBundle = bundleMap.get(ti.transactionBundleId);
        const totalWeight = bundleWeightTotals.get(ti.transactionBundleId) ?? 0;
        const itemWeight = Math.max(0, ti.dailyPriceSnapshot * ti.qty);
        if (parentBundle && totalWeight > 0) {
          itemRev = Math.round(
            (parentBundle.subtotal * itemWeight) / totalWeight
          );
        }
      }

      const existing = itemRankingMap.get(ti.itemId);
      if (existing) {
        existing.txIds.add(tx.id);
        existing.totalUnits += ti.qty;
        existing.estimatedRevenue += itemRev;
      } else {
        itemRankingMap.set(ti.itemId, {
          itemId: ti.itemId,
          itemName: ti.itemNameSnapshot,
          categoryName: ti.item.category.name,
          brand: ti.brandSnapshot,
          subCategory: ti.subCategorySnapshot,
          txIds: new Set([tx.id]),
          totalUnits: ti.qty,
          estimatedRevenue: itemRev,
        });
      }
    }

    const standaloneItems = tx.items.filter((i) => !i.transactionBundleId);
    const itemsSummaryList = [
      ...tx.bundles.map((b) => `${b.qty}x ${b.bundleNameSnapshot}`),
      ...standaloneItems.map(
        (i) =>
          `${i.qty}x ${i.itemNameSnapshot}${
            i.brandSnapshot ? ` (${i.brandSnapshot})` : ""
          }`
      ),
    ];
    const totalUnits =
      tx.bundles.reduce((s, b) => s + b.qty, 0) +
      standaloneItems.reduce((s, i) => s + i.qty, 0);

    return {
      id: tx.id,
      invoiceCode: tx.invoiceCode,
      createdAt: tx.createdAt,
      pickupAt: tx.pickupAt,
      returnAt: tx.returnAt,
      renterName: tx.renterName?.trim() || tx.customer.name,
      customerName: tx.customer.name,
      customerWhatsapp: tx.customer.whatsapp,
      itemsSummary: itemsSummaryList.join(", "),
      totalUnits,
      rentalSubtotal: tx.rentalSubtotal,
      discountAmount: tx.discountAmount,
      penaltyAmount,
      totalAmount: tx.totalAmount,
      paidAmount: tx.paidAmount,
      remainingAmount,
      paymentStatus: tx.paymentStatus,
      derivedPaymentStatus: paymentInfo.status,
      derivedPaymentLabel: paymentInfo.label,
      derivedPaymentShortLabel: paymentInfo.shortLabel,
      status: tx.status,
    };
  });

  const totalPenalty = totalLateFee + totalDamageFee + totalCleaningFee;

  let totalExpenses = 0;
  const expenseCategoryMap = new Map<string, { category: string; count: number; totalAmount: number }>();

  for (const exp of expenses) {
    totalExpenses += exp.amount;
    const prev = expenseCategoryMap.get(exp.category);
    if (prev) {
      prev.count += 1;
      prev.totalAmount += exp.amount;
    } else {
      expenseCategoryMap.set(exp.category, {
        category: exp.category,
        count: 1,
        totalAmount: exp.amount,
      });
    }
  }

  const topItems = Array.from(itemRankingMap.values())
    .map((row) => ({
      itemId: row.itemId,
      itemName: row.itemName,
      categoryName: row.categoryName,
      brand: row.brand,
      subCategory: row.subCategory,
      txCount: row.txIds.size,
      totalUnits: row.totalUnits,
      estimatedRevenue: row.estimatedRevenue,
    }))
    .sort((a, b) => {
      if (b.totalUnits !== a.totalUnits) return b.totalUnits - a.totalUnits;
      return b.estimatedRevenue - a.estimatedRevenue;
    })
    .slice(0, 10);

  const expenseByCategory = Array.from(expenseCategoryMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount
  );

  const isKasir = session.role === "KASIR";

  return NextResponse.json({
    userRole: session.role,
    period: { month, year },
    summary: {
      totalTransactions: transactions.length,
      totalRevenue,
      totalPaid,
      totalReceivable,
      totalPenalty,
      totalLateFee,
      totalDamageFee,
      totalCleaningFee,
      totalDiscount,
      totalExpenses: isKasir ? 0 : totalExpenses,
      netCashflow: isKasir ? 0 : totalPaid - totalExpenses,
      netProfitEstimate: isKasir ? 0 : totalRevenue - totalExpenses,
    },
    topItems,
    expenseByCategory: isKasir ? [] : expenseByCategory,
    expenses,
    transactions: formattedTransactions,
  });
}
