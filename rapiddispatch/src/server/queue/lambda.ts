import { notifyPatient } from "./consumer";
import { notificationEventSchema } from "./queue";

export type SqsBatch = { Records: { messageId: string; body: string }[] };
export async function handler(
  event: SqsBatch,
): Promise<{ batchItemFailures: { itemIdentifier: string }[] }> {
  const batchItemFailures: { itemIdentifier: string }[] = [];
  for (const record of event.Records) {
    try {
      notifyPatient(notificationEventSchema.parse(JSON.parse(record.body)));
    } catch (error) {
      console.error(
        "Notification failed",
        { messageId: record.messageId },
        error,
      );
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures };
}
