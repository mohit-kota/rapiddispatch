import type { Pool, PoolClient } from "pg";
import { transaction } from "../db";
import {
  notificationEventSchema,
  type NotificationEvent,
  type NotificationQueue,
} from "./queue";

export async function recordNotification(
  client: PoolClient,
  event: NotificationEvent,
): Promise<void> {
  await client.query(
    "INSERT INTO notification_outbox (id, payload) VALUES ($1, $2)",
    [event.id, event],
  );
}

export async function publishOutbox(
  pool: Pool,
  queue: NotificationQueue,
  limit = 25,
): Promise<number> {
  return transaction(pool, async (client) => {
    const { rows } = await client.query<{ id: string; payload: unknown }>(
      "SELECT id, payload FROM notification_outbox WHERE published_at IS NULL ORDER BY created_at, id LIMIT $1 FOR UPDATE SKIP LOCKED",
      [limit],
    );
    for (const row of rows) {
      await queue.publish(notificationEventSchema.parse(row.payload));
      // A crash after SQS accepts a message can cause a duplicate on retry.
      await client.query(
        "UPDATE notification_outbox SET published_at = now() WHERE id = $1",
        [row.id],
      );
    }
    return rows.length;
  });
}
