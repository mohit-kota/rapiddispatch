import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { route } from "@/server/http";
import {
  getDailySummary,
  istDate,
  reportQuerySchema,
} from "@/server/reports/service";
export const dynamic = "force-dynamic";
export const GET = route(async (request: Request) => {
  const query = reportQuerySchema.parse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return NextResponse.json(
    await getDailySummary(getDb(), query.date ?? istDate()),
  );
});
