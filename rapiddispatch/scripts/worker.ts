import "dotenv/config";
import { logger } from "../src/server/observability/logger";
import {
  registerTracing,
  shutdownTracing,
} from "../src/server/observability/register";
import { setTimeout } from "node:timers/promises";
import { getDb } from "../src/server/db";
import { publishOutbox } from "../src/server/queue/outbox";
import { consumeNotifications } from "../src/server/queue/consumer";
import { getSqsQueue } from "../src/server/queue/sqs-queue";

registerTracing("rapiddispatch-worker");
const controller = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => controller.abort());
async function run(): Promise<void> {
  const db = getDb();
  const queue = getSqsQueue();
  logger.info("worker.started");
  try {
    while (!controller.signal.aborted) {
      try {
        await publishOutbox(db, queue);
      } catch (error) {
        logger.error({ err: error }, "notification.publication_retry_pending");
      }
      try {
        await consumeNotifications(queue);
      } catch (error) {
        logger.error({ err: error }, "notification.delivery_retry_pending");
      }
      await setTimeout(1500, undefined, { signal: controller.signal }).catch(
        (error: unknown) => {
          if (!controller.signal.aborted) throw error;
        },
      );
    }
  } finally {
    queue.close();
    await db.$disconnect();
    await shutdownTracing();
  }
}
run().catch((error: unknown) => {
  logger.fatal({ err: error }, "worker.failed");
  process.exitCode = 1;
});
