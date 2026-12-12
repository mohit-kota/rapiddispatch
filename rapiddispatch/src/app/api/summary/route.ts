import { NextResponse } from "next/server";
import { getSummary } from "@/server/reports/service";
import { getDb } from "@/server/db";
import { route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () =>
  NextResponse.json(await getSummary(getDb())),
);
