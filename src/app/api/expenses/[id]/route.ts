import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { EXPENSE_PAYMENT_METHODS, parseWibDateInput } from "@/lib/reports";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Data pengeluaran tidak ditemukan." },
        { status: 404 }
      );
    }

    const nextDate =
      body.expenseDate !== undefined
        ? parseWibDateInput(String(body.expenseDate))
        : existing.expenseDate;
    if (!nextDate) {
      return NextResponse.json(
        { error: "Tanggal pengeluaran tidak valid." },
        { status: 400 }
      );
    }

    const nextCategory =
      body.category !== undefined
        ? String(body.category).trim()
        : existing.category;
    const nextPaymentMethod =
      body.paymentMethod !== undefined &&
      EXPENSE_PAYMENT_METHODS.includes(
        String(body.paymentMethod).trim() as (typeof EXPENSE_PAYMENT_METHODS)[number]
      )
        ? String(body.paymentMethod).trim()
        : existing.paymentMethod;
    const nextDescription =
      body.description !== undefined
        ? String(body.description).trim()
        : existing.description;
    const nextAmount =
      body.amount !== undefined
        ? Math.round(Number(body.amount))
        : existing.amount;

    if (!nextCategory || !nextDescription) {
      return NextResponse.json(
        { error: "Kategori dan keterangan wajib diisi." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      return NextResponse.json(
        { error: "Nominal harus lebih dari Rp 0." },
        { status: 400 }
      );
    }

    const expense = await prisma.expense.update({
      where: { id },
      data: {
        expenseDate: nextDate,
        category: nextCategory,
        paymentMethod: nextPaymentMethod,
        description: nextDescription,
        amount: nextAmount,
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ expense });
  } catch (error) {
    console.error("Update expense error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data pengeluaran." },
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
    await prisma.expense.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Delete expense error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus data pengeluaran." },
      { status: 400 }
    );
  }
}
