import { randomUUID } from "node:crypto";
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  SendMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { SqsQueue } from "@/server/queue/sqs-queue";
import { consumeNotifications } from "@/server/queue/consumer";
import type { NotificationEvent } from "@/server/queue/queue";

const endpoint = process.env.SQS_TEST_ENDPOINT ?? "http://localhost:4566";
if (!["localhost", "127.0.0.1"].includes(new URL(endpoint).hostname))
  throw new Error(
    "SQS tests must use local LocalStack, never a production queue.",
  );
const client = new SQSClient({
  endpoint,
  region: "ap-south-1",
  credentials: { accessKeyId: "test", secretAccessKey: "test" },
});
const event: NotificationEvent = {
  id: randomUUID(),
  bookingId: randomUUID(),
  type: "booking.assigned",
  patientName: "LocalStack Demo",
  phone: "+919000000000",
  vehicleNumber: "DEMO-1",
};
const createdQueues: string[] = [];
let queueUrl: string;
let queue: SqsQueue;
async function createQueue(attributes: Record<string, string> = {}) {
  const { QueueUrl } = await client.send(
    new CreateQueueCommand({
      QueueName: `rapiddispatch-test-${randomUUID()}`,
      Attributes: { VisibilityTimeout: "1", ...attributes },
    }),
  );
  if (!QueueUrl) throw new Error("LocalStack did not return a queue URL.");
  createdQueues.push(QueueUrl);
  return QueueUrl;
}
async function expectDelivered(expected: number) {
  let delivered = 0;
  await vi.waitFor(
    async () => {
      delivered += await consumeNotifications(queue, vi.fn());
      expect(delivered).toBe(expected);
    },
    { timeout: 5000, interval: 100 },
  );
}
beforeEach(async () => {
  queueUrl = await createQueue();
  queue = new SqsQueue(client, queueUrl, 0);
});
afterEach(async () => {
  for (const url of createdQueues.splice(0))
    await client.send(new DeleteQueueCommand({ QueueUrl: url }));
});
afterAll(() => {
  client.destroy();
});

describe("real SQS operations through LocalStack", () => {
  it("publishes, consumes and acknowledges both event types", async () => {
    await queue.publish(event);
    await queue.publish({
      ...event,
      id: randomUUID(),
      type: "booking.completed",
    });
    await expectDelivered(2);
    expect(await queue.consume(vi.fn())).toBe(0);
  });
  it("redelivers after a failed handler instead of deleting the message", async () => {
    await queue.publish(event);
    await expect(
      queue.consume(async () => {
        throw new Error("SMS unavailable");
      }),
    ).rejects.toBeInstanceOf(AggregateError);
    await expectDelivered(1);
  });
  it("does not hand one in-flight message to two concurrent consumers", async () => {
    await queue.publish(event);
    const handler = vi.fn(async () => {});
    const results = await Promise.all([
      queue.consume(handler),
      queue.consume(handler),
    ]);
    expect(results.reduce((sum, count) => sum + count, 0)).toBe(1);
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("acknowledges valid messages even when another message is malformed", async () => {
    await client.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,
        MessageBody: "malformed-json",
      }),
    );
    await queue.publish(event);
    const handler = vi.fn(async () => {});
    await expect(queue.consume(handler)).rejects.toBeInstanceOf(AggregateError);
    expect(handler).toHaveBeenCalledWith(event);
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("moves repeatedly failing messages to a dead-letter queue", async () => {
    const deadLetterUrl = await createQueue();
    const { Attributes } = await client.send(
      new GetQueueAttributesCommand({
        QueueUrl: deadLetterUrl,
        AttributeNames: ["QueueArn"],
      }),
    );
    queueUrl = await createQueue({
      RedrivePolicy: JSON.stringify({
        deadLetterTargetArn: Attributes?.QueueArn,
        maxReceiveCount: "1",
      }),
    });
    queue = new SqsQueue(client, queueUrl, 0);
    await queue.publish(event);
    await expect(
      queue.consume(async () => {
        throw new Error("Poison message");
      }),
    ).rejects.toBeInstanceOf(AggregateError);
    const dlq = new SqsQueue(client, deadLetterUrl, 0);
    await vi.waitFor(
      async () => {
        await queue
          .consume(async () => {
            throw new Error("Still failing");
          })
          .catch(() => {});
        expect(await dlq.consume(async () => {})).toBe(1);
      },
      { timeout: 7000, interval: 250 },
    );
  });
});
