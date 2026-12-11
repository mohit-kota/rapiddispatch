import { NextResponse } from "next/server";
import { listAmbulances } from "@/server/bookings";
import { getPool } from "@/server/db";
import { route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () =>
  NextResponse.json({ data: await listAmbulances(getPool()) }),
);
