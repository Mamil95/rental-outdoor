import { NextRequest, NextResponse } from "next/server";
import { CustomerFlag } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiSession } from "@/lib/auth";
import { normalizeWhatsapp } from "@/lib/format";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      transactions: {
        include: {
          items: { select: { itemNameSnapshot: true, qty: true, transactionBundleId: true } },
          bundles: { select: { bundleNameSnapshot: true, qty: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!customer) {
    return NextResponse.json(
      { error: "Pelanggan tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ customer });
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

    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Pelanggan tidak ditemukan." },
        { status: 404 }
      );
    }

    const nextName =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!nextName) {
      return NextResponse.json(
        { error: "Nama lengkap wajib diisi." },
        { status: 400 }
      );
    }

    const nextWhatsapp =
      body.whatsapp !== undefined
        ? normalizeWhatsapp(String(body.whatsapp))
        : existing.whatsapp;

    if (!nextWhatsapp || nextWhatsapp.length < 9) {
      return NextResponse.json(
        { error: "Nomor WhatsApp tidak valid (minimal 9 digit, contoh 0858...)." },
        { status: 400 }
      );
    }

    if (nextWhatsapp !== existing.whatsapp) {
      const duplicate = await prisma.customer.findFirst({
        where: {
          whatsapp: nextWhatsapp,
          id: { not: id },
        },
        select: { id: true, name: true },
      });
      if (duplicate) {
        return NextResponse.json(
          {
            error: `Nomor WhatsApp ${nextWhatsapp} sudah terdaftar pada pelanggan "${duplicate.name}".`,
          },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.customer.update({
      where: { id },
      data: {
        name: nextName,
        whatsapp: nextWhatsapp,
        flag:
          body.flag !== undefined &&
          Object.values(CustomerFlag).includes(body.flag)
            ? (body.flag as CustomerFlag)
            : existing.flag,
        notes:
          body.notes !== undefined
            ? String(body.notes).trim() || null
            : existing.notes,
      },
    });

    return NextResponse.json({ customer: updated });
  } catch (error) {
    console.error("Update customer error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui profil pelanggan." },
      { status: 400 }
    );
  }
}
