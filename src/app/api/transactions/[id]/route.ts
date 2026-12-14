import { NextRequest, NextResponse } from "next/server";
import { ItemPricingType, PaymentStatus, TransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const transaction = await prisma.transaction.findUnique({
    where: { id },
    include: {
      customer: true,
      createdBy: { select: { id: true, name: true, username: true } },
      bundles: true,
      items: {
        include: {
          item: {
            select: {
              id: true,
              sku: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { id: "asc" },
      },
    },
  });

  if (!transaction) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ transaction });
}

export async function PATCH(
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
      include: {
        items: {
          select: { itemId: true, qty: true, pricingTypeSnapshot: true },
        },
      },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    const nextData: Record<string, unknown> = {};
    let shouldRestockSaleItems = false;

    if (
      body.status &&
      Object.values(TransactionStatus).includes(body.status as TransactionStatus)
    ) {
      if (existing.status === TransactionStatus.SELESAI) {
        return NextResponse.json(
          { error: "Transaksi yang sudah selesai tidak dapat diubah statusnya." },
          { status: 400 }
        );
      }
      if (
        body.status === TransactionStatus.DIBATALKAN &&
        existing.status !== TransactionStatus.DIBATALKAN
      ) {
        shouldRestockSaleItems = true;
      }
      nextData.status = body.status as TransactionStatus;
    }

    if (body.addPaymentAmount !== undefined) {
      const addPay = Math.max(0, Math.round(Number(body.addPaymentAmount)));
      const newPaid = existing.paidAmount + addPay;
      nextData.paidAmount = newPaid;
      nextData.paymentStatus =
        newPaid >= existing.totalAmount
          ? PaymentStatus.LUNAS
          : PaymentStatus.DP;
    }

    if (body.markLunas === true) {
      nextData.paidAmount = existing.totalAmount;
      nextData.paymentStatus = PaymentStatus.LUNAS;
    }

    if (body.notes !== undefined) {
      nextData.notes = String(body.notes).trim() || null;
    }

    const updated = await prisma.$transaction(
      async (tx) => {
        if (shouldRestockSaleItems) {
          const restockByItem = new Map<string, number>();
          for (const ti of existing.items) {
            if (ti.pricingTypeSnapshot === ItemPricingType.SALE && ti.qty > 0) {
              restockByItem.set(
                ti.itemId,
                (restockByItem.get(ti.itemId) ?? 0) + ti.qty
              );
            }
          }
          for (const [itemId, qty] of restockByItem.entries()) {
            await tx.item.update({
              where: { id: itemId },
              data: { totalStock: { increment: qty } },
            });
          }
        }

        return tx.transaction.update({
          where: { id },
          data: nextData,
          include: {
            customer: true,
            bundles: true,
            items: true,
          },
        });
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return NextResponse.json({ transaction: updated });
  } catch (error) {
    console.error("Update transaction error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui transaksi." },
      { status: 400 }
    );
  }
}
