import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import {
  notificationEventSchema,
  type NotificationEvent,
  type NotificationHandler,
  type NotificationQueue,
} from "./queue";

export class SqsQueue implements NotificationQueue {
  constructor(
    private readonly client: SQSClient,
    private readonly queueUrl: string,
    private readonly waitTimeSeconds = 10,
  ) {}

  async publish(event: NotificationEvent): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(event),
      }),
    );
  }

  async consume(handler: NotificationHandler, limit = 10): Promise<number> {
    const { Messages = [] } = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.queueUrl,
        MaxNumberOfMessages: Math.min(limit, 10),
        WaitTimeSeconds: this.waitTimeSeconds,
      }),
    );
    let processed = 0;
    const failures: unknown[] = [];
    for (const message of Messages) {
      try {
        if (!message.Body || !message.ReceiptHandle)
          throw new Error("SQS message is missing its body or receipt handle.");
        await handler(notificationEventSchema.parse(JSON.parse(message.Body)));
        await this.client.send(
          new DeleteMessageCommand({
            QueueUrl: this.queueUrl,
            ReceiptHandle: message.ReceiptHandle,
          }),
        );
        processed++;
      } catch (error) {
        // Do not acknowledge failures; SQS retries them after the visibility timeout.
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "Some SQS notifications failed and will be retried.",
      );
    return processed;
  }

  close(): void {
    this.client.destroy();
  }
}

let queue: SqsQueue | undefined;
export function getSqsQueue(): SqsQueue {
  const queueUrl = process.env.SQS_QUEUE_URL;
  if (!queueUrl)
    throw new Error("SQS_QUEUE_URL is required. See .env.example.");
  return (queue ??= new SqsQueue(
    new SQSClient({
      region: process.env.AWS_REGION ?? "ap-south-1",
      retryMode: "standard",
      maxAttempts: 3,
      requestHandler: { connectionTimeout: 2000, requestTimeout: 15000 },
      endpoint: process.env.SQS_ENDPOINT || undefined,
    }),
    queueUrl,
  ));
}
