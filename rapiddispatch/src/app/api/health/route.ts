import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET(): Promise<Response> {
  try {
    await getDb().booking.count();
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503 });
  }
}
