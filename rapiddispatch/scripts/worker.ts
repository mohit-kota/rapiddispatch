import "dotenv/config";
import { setTimeout } from "node:timers/promises";
import { getPool } from "../src/server/db";
import { consumeNotifications } from "../src/server/queue/consumer";
import { PostgresQueue } from "../src/server/queue/postgres-queue";

const controller = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => controller.abort());
async function run(): Promise<void> {
  const pool = getPool();
  const queue = new PostgresQueue(pool);
  console.info("Notification consumer started.");
  try {
    while (!controller.signal.aborted) {
      try {
        await consumeNotifications(queue);
      } catch (error) {
        console.error("Notification batch failed; retrying.", error);
      }
      await setTimeout(1500, undefined, { signal: controller.signal }).catch(
        (error: unknown) => {
          if (!controller.signal.aborted) throw error;
        },
      );
    }
  } finally {
    await pool.end();
  }
}
run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
