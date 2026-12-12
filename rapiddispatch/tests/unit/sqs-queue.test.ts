import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SqsQueue } from "@/server/queue/sqs-queue";
import type { NotificationEvent } from "@/server/queue/queue";

const event: NotificationEvent = {
  id: "10000000-0000-4000-8000-000000000001",
  bookingId: "20000000-0000-4000-8000-000000000001",
  type: "booking.assigned",
  patientName: "SQS Demo",
  phone: "+919000000000",
  vehicleNumber: "DEMO-1",
};
const sqs = mockClient(SQSClient);
const queue = new SqsQueue(
  new SQSClient({ region: "ap-south-1" }),
  "https://example.com/queue",
  0,
);
beforeEach(() => {
  sqs.reset();
  sqs.on(DeleteMessageCommand).resolves({});
});

describe("SQS adapter", () => {
  it("sends the full event to SQS", async () => {
    sqs.on(SendMessageCommand).resolves({});
    await queue.publish(event);
    expect(sqs.commandCalls(SendMessageCommand)[0].args[0].input).toEqual({
      QueueUrl: "https://example.com/queue",
      MessageBody: JSON.stringify(event),
    });
  });
  it("propagates publication failures so the outbox can retry", async () => {
    sqs.on(SendMessageCommand).rejects(new Error("SQS unavailable"));
    await expect(queue.publish(event)).rejects.toThrow("SQS unavailable");
  });
  it("acknowledges a message only after its handler succeeds", async () => {
    sqs.on(ReceiveMessageCommand).resolves({
      Messages: [
        {
          MessageId: "a",
          Body: JSON.stringify(event),
          ReceiptHandle: "receipt-a",
        },
      ],
    });
    const handler = vi.fn(async () => {
      expect(sqs.commandCalls(DeleteMessageCommand)).toHaveLength(0);
    });
    expect(await queue.consume(handler)).toBe(1);
    expect(handler).toHaveBeenCalledWith(event);
    expect(sqs.commandCalls(DeleteMessageCommand)[0].args[0].input).toEqual({
      QueueUrl: "https://example.com/queue",
      ReceiptHandle: "receipt-a",
    });
  });
  it("does not acknowledge failed handling", async () => {
    sqs.on(ReceiveMessageCommand).resolves({
      Messages: [{ Body: JSON.stringify(event), ReceiptHandle: "failed" }],
    });
    await expect(
      queue.consume(async () => {
        throw new Error("SMS failed");
      }),
    ).rejects.toBeInstanceOf(AggregateError);
    expect(sqs.commandCalls(DeleteMessageCommand)).toHaveLength(0);
  });
  it("leaves invalid messages for retry while acknowledging valid messages in the batch", async () => {
    sqs.on(ReceiveMessageCommand).resolves({
      Messages: [
        { Body: "not-json", ReceiptHandle: "bad" },
        { Body: JSON.stringify(event), ReceiptHandle: "good" },
      ],
    });
    const handler = vi.fn(async () => {});
    await expect(queue.consume(handler)).rejects.toBeInstanceOf(AggregateError);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(sqs.commandCalls(DeleteMessageCommand)).toHaveLength(1);
    expect(
      sqs.commandCalls(DeleteMessageCommand)[0].args[0].input,
    ).toMatchObject({ ReceiptHandle: "good" });
  });
  it("does not report success when SQS acknowledgement fails", async () => {
    sqs.on(ReceiveMessageCommand).resolves({
      Messages: [{ Body: JSON.stringify(event), ReceiptHandle: "receipt" }],
    });
    sqs.on(DeleteMessageCommand).rejects(new Error("Delete failed"));
    await expect(queue.consume(async () => {})).rejects.toBeInstanceOf(
      AggregateError,
    );
  });
  it("handles an empty queue and caps receives at SQS's ten-message maximum", async () => {
    sqs.on(ReceiveMessageCommand).resolves({});
    expect(await queue.consume(vi.fn(), 25)).toBe(0);
    expect(
      sqs.commandCalls(ReceiveMessageCommand)[0].args[0].input,
    ).toMatchObject({ MaxNumberOfMessages: 10, WaitTimeSeconds: 0 });
  });
  it.each([{ ReceiptHandle: "receipt" }, { Body: JSON.stringify(event) }])(
    "rejects incomplete messages without acknowledging them: %j",
    async (message) => {
      sqs.on(ReceiveMessageCommand).resolves({ Messages: [message] });
      await expect(queue.consume(vi.fn())).rejects.toBeInstanceOf(
        AggregateError,
      );
      expect(sqs.commandCalls(DeleteMessageCommand)).toHaveLength(0);
    },
  );
});
