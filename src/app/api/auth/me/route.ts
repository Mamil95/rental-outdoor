import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";

export async function GET() {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  return NextResponse.json({ user: session });
}
