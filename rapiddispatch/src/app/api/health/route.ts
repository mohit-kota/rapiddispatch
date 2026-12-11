import { NextResponse } from "next/server";
import { getPool } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET(): Promise<Response> {
  try {
    await getPool().query("SELECT 1 FROM schema_migrations LIMIT 1");
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503 });
  }
}
