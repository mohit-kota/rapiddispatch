import { captureTraceContext } from "../observability/tracing";
import type { Database, Transaction } from "../db";
import {
  notificationEventSchema,
  type NotificationEvent,
  type NotificationQueue,
} from "./queue";

export async function recordNotification(
  tx: Transaction,
  event: NotificationEvent,
): Promise<void> {
  const traceContext = captureTraceContext();
  await tx.notificationOutbox.create({
    data: {
      id: event.id,
      payload: { ...event, ...(traceContext && { traceContext }) },
    },
  });
}
export async function publishOutbox(
  db: Database,
  queue: NotificationQueue,
  limit = 25,
): Promise<number> {
  return db.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; payload: unknown }[]>`
      SELECT id, payload FROM notification_outbox WHERE published_at IS NULL ORDER BY created_at, id LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
      for (const row of rows) {
        await queue.publish(notificationEventSchema.parse(row.payload));
        // A crash after SQS accepts a message can cause a duplicate on retry.
        await tx.notificationOutbox.update({
          where: { id: row.id },
          data: { publishedAt: new Date() },
        });
      }
      return rows.length;
    },
    { timeout: 60000 },
  );
}
