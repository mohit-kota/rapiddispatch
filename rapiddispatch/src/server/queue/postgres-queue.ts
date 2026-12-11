import type { Pool, PoolClient } from "pg";
import { transaction } from "../db";
import {
  notificationEventSchema,
  type NotificationEvent,
  type NotificationHandler,
  type NotificationQueue,
} from "./queue";

export async function enqueueNotification(
  client: PoolClient,
  event: NotificationEvent,
): Promise<void> {
  await client.query(
    "INSERT INTO notification_events (id, payload) VALUES ($1, $2)",
    [event.id, event],
  );
}

export class PostgresQueue implements NotificationQueue {
  constructor(private readonly pool: Pool) {}
  async publish(event: NotificationEvent): Promise<void> {
    await transaction(this.pool, (client) =>
      enqueueNotification(client, event),
    );
  }
  async consume(handler: NotificationHandler, limit = 25): Promise<number> {
    return transaction(this.pool, async (client) => {
      const { rows } = await client.query<{ id: string; payload: unknown }>(
        "SELECT id, payload FROM notification_events WHERE processed_at IS NULL ORDER BY created_at, id LIMIT $1 FOR UPDATE SKIP LOCKED",
        [limit],
      );
      for (const row of rows) {
        await handler(notificationEventSchema.parse(row.payload));
        await client.query(
          "UPDATE notification_events SET processed_at = now() WHERE id = $1",
          [row.id],
        );
      }
      return rows.length;
    });
  }
}
