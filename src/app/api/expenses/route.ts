import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import {
  EXPENSE_PAYMENT_METHODS,
  getWibMonthRange,
  parseWibDateInput,
} from "@/lib/reports";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const { month, year, startUtc, endExclusiveUtc } = getWibMonthRange(
    searchParams.get("month"),
    searchParams.get("year")
  );

  const expenses = await prisma.expense.findMany({
    where: {
      expenseDate: { gte: startUtc, lt: endExclusiveUtc },
    },
    include: {
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ expenses, month, year });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsedDate = parseWibDateInput(String(body?.expenseDate ?? ""));
    const category = String(body?.category ?? "").trim();
    const paymentMethodRaw = String(body?.paymentMethod ?? "").trim();
    const paymentMethod = EXPENSE_PAYMENT_METHODS.includes(
      paymentMethodRaw as (typeof EXPENSE_PAYMENT_METHODS)[number]
    )
      ? paymentMethodRaw
      : EXPENSE_PAYMENT_METHODS[0];
    const description = String(body?.description ?? "").trim();
    const amount = Math.round(Number(body?.amount ?? 0));

    if (!parsedDate) {
      return NextResponse.json(
        { error: "Tanggal pengeluaran tidak valid." },
        { status: 400 }
      );
    }
    if (!category || !description) {
      return NextResponse.json(
        { error: "Kategori dan keterangan pengeluaran wajib diisi." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Nominal pengeluaran harus lebih dari Rp 0." },
        { status: 400 }
      );
    }

    const expense = await prisma.expense.create({
      data: {
        expenseDate: parsedDate,
        category,
        paymentMethod,
        description,
        amount,
        createdById: session.userId,
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    console.error("Create expense error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan catatan pengeluaran." },
      { status: 400 }
    );
  }
}
