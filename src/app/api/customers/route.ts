import { NextRequest, NextResponse } from "next/server";
import { CustomerFlag, TransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { normalizeWhatsapp } from "@/lib/format";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const lookup = searchParams.get("lookup");
  const q = searchParams.get("q")?.trim();
  const flag = searchParams.get("flag");

  if (lookup) {
    const normalized = normalizeWhatsapp(lookup);
    if (!normalized) {
      return NextResponse.json({ customer: null });
    }
    const customer = await prisma.customer.findUnique({
      where: { whatsapp: normalized },
      include: {
        _count: { select: { transactions: true } },
      },
    });
    return NextResponse.json({ customer });
  }

  const customers = await prisma.customer.findMany({
    where: {
      flag:
        flag && flag !== "ALL" && Object.values(CustomerFlag).includes(flag as CustomerFlag)
          ? (flag as CustomerFlag)
          : undefined,
      OR: q
        ? [
            { name: { contains: q } },
            { whatsapp: { contains: normalizeWhatsapp(q) || q } },
            { transactions: { some: { renterName: { contains: q } } } },
          ]
        : undefined,
    },
    include: {
      transactions: {
        where: { status: { not: TransactionStatus.DIBATALKAN } },
        select: {
          id: true,
          renterName: true,
          totalAmount: true,
          createdAt: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const enriched = customers.map((c) => {
    const totalSpent = c.transactions.reduce((sum, t) => sum + t.totalAmount, 0);
    const subNameSet = new Set<string>();
    for (const t of c.transactions) {
      const rn = t.renterName?.trim();
      if (rn && rn.toLowerCase() !== c.name.trim().toLowerCase()) {
        subNameSet.add(rn);
      }
    }
    return {
      id: c.id,
      name: c.name,
      whatsapp: c.whatsapp,
      flag: c.flag,
      notes: c.notes,
      subNames: Array.from(subNameSet),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      transactionCount: c.transactions.length,
      totalSpent,
      lastTransactionAt: c.transactions[0]?.createdAt ?? null,
    };
  });

  return NextResponse.json({ customers: enriched });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const whatsapp = normalizeWhatsapp(String(body?.whatsapp ?? ""));
    const flag = (body?.flag as CustomerFlag) || CustomerFlag.NORMAL;
    const notes = body?.notes ? String(body.notes).trim() : null;

    if (!name || !whatsapp || whatsapp.length < 9) {
      return NextResponse.json(
        { error: "Nama lengkap dan nomor WhatsApp valid wajib diisi." },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.upsert({
      where: { whatsapp },
      update: { name, flag, notes },
      create: { name, whatsapp, flag, notes },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    console.error("Create customer error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan data pelanggan." },
      { status: 400 }
    );
  }
}
