import { after } from "next/server";
import { getPool } from "./db";
import { consumeNotifications } from "./queue/consumer";
import { PostgresQueue } from "./queue/postgres-queue";

export function scheduleNotifications(): void {
  if (process.env.NOTIFICATION_MODE === "worker") return;
  // Vercel keeps after() work alive; the durable queue also allows later retries.
  after(async () => {
    try {
      await consumeNotifications(new PostgresQueue(getPool()));
    } catch (error) {
      console.error(
        "Notification delivery failed; queued events will be retried.",
        error,
      );
    }
  });
}
