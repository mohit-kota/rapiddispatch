import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { route } from "@/server/http";
import { getSqsQueue } from "@/server/queue/sqs-queue";
import { publishOutbox } from "@/server/queue/outbox";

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
    published: await publishOutbox(getDb(), getSqsQueue()),
  });
});

export const maxDuration = 60;
