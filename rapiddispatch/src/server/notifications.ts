import { logger } from "./observability/logger";
import { after } from "next/server";
import { getDb } from "./db";
import { publishOutbox } from "./queue/outbox";
import { getSqsQueue } from "./queue/sqs-queue";

export function scheduleNotifications(): void {
  if (process.env.NOTIFICATION_MODE === "worker") return;
  after(async () => {
    try {
      await publishOutbox(getDb(), getSqsQueue());
    } catch (error) {
      logger.error({ err: error }, "notification.publication_retry_pending");
    }
  });
}
