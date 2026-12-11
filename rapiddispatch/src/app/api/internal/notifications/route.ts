import { NextResponse } from "next/server";
import { getPool } from "@/server/db";
import { route } from "@/server/http";
import { PostgresQueue } from "@/server/queue/postgres-queue";
import { consumeNotifications } from "@/server/queue/consumer";

export const dynamic = "force-dynamic";
export const GET = route(async (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Notification retry endpoint is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  return NextResponse.json({
    processed: await consumeNotifications(new PostgresQueue(getPool())),
  });
});
