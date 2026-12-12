import { after } from "next/server";
import { getPool } from "./db";
import { publishOutbox } from "./queue/outbox";
import { getSqsQueue } from "./queue/sqs-queue";

export function scheduleNotifications(): void {
  if (process.env.NOTIFICATION_MODE === "worker") return;
  after(async () => {
    try {
      await publishOutbox(getPool(), getSqsQueue());
    } catch (error) {
      console.error(
        "SQS publication failed; pending events will be retried.",
        error,
      );
    }
  });
}
