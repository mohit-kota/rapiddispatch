import { SpanKind } from "@opentelemetry/api";
import { logger } from "../observability/logger";
import { flushTracing, registerTracing } from "../observability/register";
import { extractTraceContext, withSpan } from "../observability/tracing";
import { notifyPatient } from "./consumer";
import { notificationEventSchema } from "./queue";

export type SqsBatch = { Records: { messageId: string; body: string }[] };
export async function handler(
  event: SqsBatch,
): Promise<{ batchItemFailures: { itemIdentifier: string }[] }> {
  registerTracing("rapiddispatch-notifications");
  const batchItemFailures: { itemIdentifier: string }[] = [];
  try {
    for (const record of event.Records) {
      try {
        const notification = notificationEventSchema.parse(
          JSON.parse(record.body),
        );
        await withSpan(
          "notifications.process",
          () => {
            try {
              notifyPatient(notification);
            } catch (err) {
              logger.error(
                { err, eventId: notification.id },
                "notification.processing_failed",
              );
              throw err;
            }
          },
          {
            kind: SpanKind.CONSUMER,
            attributes: {
              "messaging.system": "aws_sqs",
              "messaging.operation.name": "process",
              "messaging.message.id": notification.id,
            },
          },
          extractTraceContext(notification.traceContext),
        );
      } catch (err) {
        logger.error(
          { messageId: record.messageId, err },
          "notification.retry_pending",
        );
        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
    return { batchItemFailures };
  } finally {
    await flushTracing();
  }
}
