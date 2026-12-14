import { NextResponse } from "next/server";
import { TransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { getWibMonthRange } from "@/lib/reports";

export async function GET() {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const { startUtc: startOfWibMonth, endExclusiveUtc: endOfWibMonth } =
    getWibMonthRange();

  const [
    pickupToday,
    returnToday,
    overdueList,
    todayRevenueAgg,
    monthRevenueAgg,
    todayTxCount,
    activeRentalsCount,
    items,
    activeRentedItems,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: TransactionStatus.BOOKING,
        pickupAt: { gte: startOfToday, lte: endOfToday },
      },
      include: {
        customer: { select: { id: true, name: true, whatsapp: true, flag: true } },
        _count: { select: { items: true } },
      },
      orderBy: { pickupAt: "asc" },
    }),
    prisma.transaction.findMany({
      where: {
        status: TransactionStatus.SEDANG_DISEWA,
        returnAt: { gte: now, lte: endOfToday },
      },
      include: {
        customer: { select: { id: true, name: true, whatsapp: true, flag: true } },
        _count: { select: { items: true } },
      },
      orderBy: { returnAt: "asc" },
    }),
    prisma.transaction.findMany({
      where: {
        status: TransactionStatus.SEDANG_DISEWA,
        returnAt: { lt: now },
      },
      include: {
        customer: { select: { id: true, name: true, whatsapp: true, flag: true } },
        _count: { select: { items: true } },
      },
      orderBy: { returnAt: "asc" },
    }),
    prisma.transaction.aggregate({
      where: {
        status: { not: TransactionStatus.DIBATALKAN },
        createdAt: { gte: startOfToday, lte: endOfToday },
      },
      _sum: { totalAmount: true, paidAmount: true },
    }),
    prisma.transaction.aggregate({
      where: {
        status: { not: TransactionStatus.DIBATALKAN },
        pickupAt: { gte: startOfWibMonth, lt: endOfWibMonth },
      },
      _sum: { totalAmount: true, paidAmount: true },
    }),
    prisma.transaction.count({
      where: {
        status: { not: TransactionStatus.DIBATALKAN },
        createdAt: { gte: startOfToday, lte: endOfToday },
      },
    }),
    prisma.transaction.count({
      where: { status: TransactionStatus.SEDANG_DISEWA },
    }),
    prisma.item.findMany({
      where: { isActive: true },
      select: { totalStock: true, dirtyStock: true, damagedStock: true },
    }),
    prisma.transactionItem.aggregate({
      where: {
        pricingTypeSnapshot: { not: "SALE" },
        transaction: { status: TransactionStatus.SEDANG_DISEWA },
      },
      _sum: { qty: true },
    }),
  ]);

  const totalUnits = items.reduce((acc, i) => acc + i.totalStock, 0);
  const dirtyUnits = items.reduce((acc, i) => acc + i.dirtyStock, 0);
  const damagedUnits = items.reduce((acc, i) => acc + i.damagedStock, 0);
  const rentedUnits = activeRentedItems._sum.qty ?? 0;
  const readyUnits = Math.max(
    0,
    totalUnits - dirtyUnits - damagedUnits - rentedUnits
  );

  return NextResponse.json({
    summary: {
      pickupTodayCount: pickupToday.length,
      returnTodayCount: returnToday.length,
      overdueCount: overdueList.length,
      activeRentalsCount,
      todayTxCount,
      todayRevenueTotal: todayRevenueAgg._sum.totalAmount ?? 0,
      todayRevenuePaid: todayRevenueAgg._sum.paidAmount ?? 0,
      monthRevenueTotal: monthRevenueAgg._sum.totalAmount ?? 0,
      monthRevenuePaid: monthRevenueAgg._sum.paidAmount ?? 0,
      stockSummary: {
        totalUnits,
        readyUnits,
        rentedUnits,
        dirtyUnits,
        damagedUnits,
      },
    },
    pickupToday,
    returnToday,
    overdueList,
  });
}
