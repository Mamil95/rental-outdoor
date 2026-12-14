import { NextRequest, NextResponse } from "next/server";
import {
  ItemPricingType,
  PaymentStatus,
  ReturnCondition,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";

interface CheckinItemInput {
  transactionItemId: string;
  returnedQty: number;
  isCheckedIn: boolean;
  conditionStatus: ReturnCondition;
  conditionNote?: string | null;
  dirtyUnitsCount?: number;
  damagedUnitsCount?: number;
  moveDamagedToMaintenance?: boolean;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.transaction.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (existing.status === TransactionStatus.SELESAI) {
      return NextResponse.json(
        { error: "Transaksi ini sudah selesai dikembalikan." },
        { status: 400 }
      );
    }

    if (existing.status === TransactionStatus.DIBATALKAN) {
      return NextResponse.json(
        { error: "Transaksi yang dibatalkan tidak bisa diproses pengembalian." },
        { status: 400 }
      );
    }

    const actualReturnAt = body?.actualReturnAt
      ? new Date(body.actualReturnAt)
      : new Date();
    const lateFee = Math.max(0, Math.round(Number(body?.lateFee ?? 0)));
    const damageFee = Math.max(0, Math.round(Number(body?.damageFee ?? 0)));
    const cleaningFee = Math.max(0, Math.round(Number(body?.cleaningFee ?? 0)));
    const additionalPaid = Math.max(
      0,
      Math.round(Number(body?.additionalPaid ?? 0))
    );
    const returnNotes = body?.returnNotes
      ? String(body.returnNotes).trim()
      : null;

    const itemInputs: CheckinItemInput[] = Array.isArray(body?.items)
      ? body.items
      : [];

    const totalAmount = Math.max(
      0,
      existing.rentalSubtotal +
        lateFee +
        damageFee +
        cleaningFee -
        existing.discountAmount
    );

    const newPaidAmount = existing.paidAmount + additionalPaid;
    const paymentStatus =
      newPaidAmount >= totalAmount ? PaymentStatus.LUNAS : PaymentStatus.DP;

    const updated = await prisma.$transaction(
      async (tx) => {
        const stockAdjustments = new Map<
          string,
          { addDirty: number; addDamaged: number }
        >();

        for (const entry of itemInputs) {
          const txItem = existing.items.find(
            (i) => i.id === entry.transactionItemId
          );
          if (!txItem) continue;

          const conditionStatus = Object.values(ReturnCondition).includes(
            entry.conditionStatus
          )
            ? entry.conditionStatus
            : ReturnCondition.BAIK;

          const isSale = txItem.pricingTypeSnapshot === ItemPricingType.SALE;
          const returnedQty = isSale
            ? 0
            : Math.min(
                txItem.qty,
                Math.max(0, Math.round(Number(entry.returnedQty ?? txItem.qty)))
              );

          await tx.transactionItem.update({
            where: { id: txItem.id },
            data: {
              returnedQty,
              isCheckedIn: Boolean(entry.isCheckedIn),
              conditionStatus,
              conditionNote: entry.conditionNote
                ? String(entry.conditionNote).trim()
                : null,
            },
          });

          if (!isSale && returnedQty > 0) {
            const reqDamaged = Math.min(
              returnedQty,
              Math.max(
                0,
                Math.round(
                  Number(
                    entry.damagedUnitsCount ??
                      (entry.moveDamagedToMaintenance ? 1 : 0)
                  )
                )
              )
            );
            const remainingCleanOrDirty = Math.max(0, returnedQty - reqDamaged);
            const reqDirty = Math.min(
              remainingCleanOrDirty,
              Math.max(0, Math.round(Number(entry.dirtyUnitsCount ?? 0)))
            );

            if (reqDirty > 0 || reqDamaged > 0) {
              const prev = stockAdjustments.get(txItem.itemId) ?? {
                addDirty: 0,
                addDamaged: 0,
              };
              prev.addDirty += reqDirty;
              prev.addDamaged += reqDamaged;
              stockAdjustments.set(txItem.itemId, prev);
            }
          }
        }

        for (const [itemId, adj] of stockAdjustments.entries()) {
          const itemRecord = await tx.item.findUnique({
            where: { id: itemId },
            select: { totalStock: true, dirtyStock: true, damagedStock: true },
          });
          if (itemRecord) {
            const nextDamaged = Math.min(
              itemRecord.totalStock,
              itemRecord.damagedStock + adj.addDamaged
            );
            const maxDirtyRoom = Math.max(0, itemRecord.totalStock - nextDamaged);
            const nextDirty = Math.min(
              maxDirtyRoom,
              itemRecord.dirtyStock + adj.addDirty
            );
            await tx.item.update({
              where: { id: itemId },
              data: {
                dirtyStock: nextDirty,
                damagedStock: nextDamaged,
              },
            });
          }
        }

        return tx.transaction.update({
          where: { id },
          data: {
            status: TransactionStatus.SELESAI,
            actualReturnAt,
            lateFee,
            damageFee,
            cleaningFee,
            totalAmount,
            paidAmount: newPaidAmount,
            paymentStatus,
            returnNotes,
          },
          include: {
            customer: true,
            bundles: true,
            items: true,
          },
        });
      },
      { maxWait: 10000, timeout: 25000 }
    );

    return NextResponse.json({ transaction: updated });
  } catch (error) {
    console.error("Check-in error:", error);
    return NextResponse.json(
      { error: "Gagal memproses pengembalian barang." },
      { status: 400 }
    );
  }
}
