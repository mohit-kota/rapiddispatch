import "dotenv/config";
import { setTimeout } from "node:timers/promises";
import { getPool } from "../src/server/db";
import { publishOutbox } from "../src/server/queue/outbox";
import { consumeNotifications } from "../src/server/queue/consumer";
import { getSqsQueue } from "../src/server/queue/sqs-queue";

const controller = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => controller.abort());
async function run(): Promise<void> {
  const pool = getPool();
  const queue = getSqsQueue();
  console.info("SQS publisher and notification consumer started.");
  try {
    while (!controller.signal.aborted) {
      try {
        await publishOutbox(pool, queue);
      } catch (error) {
        console.error(
          "SQS publication failed; retrying pending events.",
          error,
        );
      }
      try {
        await consumeNotifications(queue);
      } catch (error) {
        console.error(
          "Notification delivery failed; SQS will retry unacknowledged messages.",
          error,
        );
      }
      await setTimeout(1500, undefined, { signal: controller.signal }).catch(
        (error: unknown) => {
          if (!controller.signal.aborted) throw error;
        },
      );
    }
  } finally {
    queue.close();
    await pool.end();
  }
}
run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
