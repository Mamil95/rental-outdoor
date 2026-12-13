import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { getAvailabilityForRange } from "@/lib/availability";
import { calculateRentalPeriods } from "@/lib/format";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const pickupStr = searchParams.get("pickupAt");
  const returnStr = searchParams.get("returnAt");

  if (!pickupStr || !returnStr) {
    return NextResponse.json(
      { error: "Parameter pickupAt dan returnAt wajib diisi." },
      { status: 400 }
    );
  }

  const pickupAt = new Date(pickupStr);
  const returnAt = new Date(returnStr);

  if (Number.isNaN(pickupAt.getTime()) || Number.isNaN(returnAt.getTime())) {
    return NextResponse.json(
      { error: "Format tanggal tidak valid." },
      { status: 400 }
    );
  }

  if (returnAt <= pickupAt) {
    return NextResponse.json(
      { error: "Tanggal kembali harus lebih lambat dari tanggal ambil." },
      { status: 400 }
    );
  }

  const { durationHours, periods, priceMultiplier } = calculateRentalPeriods(
    pickupAt,
    returnAt
  );
  const availability = await getAvailabilityForRange(pickupAt, returnAt);

  return NextResponse.json({
    pickupAt: pickupAt.toISOString(),
    returnAt: returnAt.toISOString(),
    durationHours,
    periods,
    priceMultiplier,
    ...availability,
  });
}
