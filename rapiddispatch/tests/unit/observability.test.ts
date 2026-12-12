import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  context,
  propagation,
  trace,
  SpanStatusCode,
} from "@opentelemetry/api";
import { registerOTel } from "@vercel/otel";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { mockClient } from "aws-sdk-client-mock";
import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} from "@aws-sdk/client-sqs";
import { createLogger, requestContext } from "@/server/observability/logger";
import {
  withSpan,
  captureTraceContext,
  extractTraceContext,
} from "@/server/observability/tracing";
import { errorMetadata } from "@/server/observability/errors";
import { telemetryHeaders } from "@/server/observability/register";
import { SqsQueue } from "@/server/queue/sqs-queue";
import { route } from "@/server/http";

const exporter = new InMemorySpanExporter();
const processor = new SimpleSpanProcessor(exporter);
const sqs = mockClient(SQSClient);
const event = {
  id: "10000000-0000-4000-8000-000000000001",
  bookingId: "20000000-0000-4000-8000-000000000001",
  type: "booking.completed" as const,
  patientName: "Secret Patient",
  phone: "+919000000111",
  vehicleNumber: "DEMO-1",
};
beforeAll(() => {
  vi.stubEnv("OTEL_SDK_DISABLED", "");
  trace.disable();
  context.disable();
  propagation.disable();
  registerOTel({
    serviceName: "test",
    spanProcessors: [processor],
    instrumentations: [],
    propagators: ["tracecontext"],
  });
});
beforeEach(() => {
  exporter.reset();
  sqs.reset();
});
afterAll(async () => {
  await processor.shutdown();
  trace.disable();
  context.disable();
  propagation.disable();
  vi.unstubAllEnvs();
  sqs.restore();
});

it("parents nested spans, ends them, and preserves return values", async () => {
  expect(
    await withSpan("parent", () => withSpan("child", async () => 42)),
  ).toBe(42);
  const spans = exporter.getFinishedSpans();
  const parent = spans.find((span) => span.name === "parent")!;
  const child = spans.find((span) => span.name === "child")!;
  expect(child.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
  expect(child.spanContext().traceId).toBe(parent.spanContext().traceId);
});
it("marks errors without exporting error messages or SQL values", async () => {
  const error = new Error("patientName=Secret Patient password=secret");
  await expect(
    withSpan("failed", async () => {
      throw error;
    }),
  ).rejects.toBe(error);
  const span = exporter.getFinishedSpans()[0];
  expect(span.status.code).toBe(SpanStatusCode.ERROR);
  expect(span.events).toHaveLength(1);
  expect(JSON.stringify(span.events)).not.toContain("Secret Patient");
  expect(errorMetadata(error).stack).toBeTruthy();
  expect(errorMetadata("secret")).toEqual({ type: "string" });
});
it("adds matching trace IDs to response headers, logs and database-style child spans", async () => {
  const lines: string[] = [];
  vi.stubEnv("LOG_LEVEL", "info");
  const logger = createLogger({
    write: (line) => {
      lines.push(line);
    },
  });
  const response = await route(async (request: Request) => {
    expect(request.method).toBe("GET");
    logger.info(
      { phone: event.phone, patientName: event.patientName },
      "safe test",
    );
    return Response.json({ ok: true });
  })(new Request("https://dispatch.test/api/bookings/secret-id?phone=secret"));
  const log = JSON.parse(lines[0]);
  expect(log.requestId).toBe(response.headers.get("X-Request-ID"));
  expect(log.traceId).toBe(response.headers.get("X-Trace-ID"));
  expect(log.spanId).toBeTruthy();
  expect(log.patientName).toBe("[Redacted]");
  expect(
    JSON.stringify(exporter.getFinishedSpans().map((span) => span.attributes)),
  ).not.toContain("secret");
  vi.stubEnv("LOG_LEVEL", "silent");
});
it("keeps concurrent request IDs separate across async work", async () => {
  const lines: string[] = [];
  vi.stubEnv("LOG_LEVEL", "info");
  const logger = createLogger({
    write: (line) => {
      lines.push(line);
    },
  });
  await Promise.all(
    ["first", "second"].map((requestId) =>
      requestContext.run({ requestId }, async () => {
        await Promise.resolve();
        logger.info({ operation: requestId }, "test");
      }),
    ),
  );
  expect(
    lines
      .map((line) => JSON.parse(line))
      .map((line) => [line.requestId, line.operation]),
  ).toEqual([
    ["first", "first"],
    ["second", "second"],
  ]);
  vi.stubEnv("LOG_LEVEL", "silent");
});
it("propagates a persisted event's trace through publication, processing and retry", async () => {
  let carrier: ReturnType<typeof captureTraceContext>;
  await withSpan("assignment", async () => {
    carrier = captureTraceContext();
  });
  expect(carrier?.traceparent).toBeTruthy();
  sqs.on(SendMessageCommand).resolves({});
  sqs.on(DeleteMessageCommand).resolves({});
  const queue = new SqsQueue(
    new SQSClient({ region: "ap-south-1" }),
    "https://example.test/queue",
    0,
  );
  await queue.publish({ ...event, traceContext: carrier });
  const body =
    sqs.commandCalls(SendMessageCommand)[0].args[0].input.MessageBody!;
  sqs
    .on(ReceiveMessageCommand)
    .resolves({ Messages: [{ Body: body, ReceiptHandle: "receipt" }] });
  await expect(
    queue.consume(async () => {
      throw new Error("retry");
    }),
  ).rejects.toBeInstanceOf(AggregateError);
  expect(sqs.commandCalls(DeleteMessageCommand)).toHaveLength(0);
  expect(await queue.consume(async () => undefined)).toBe(1);
  const spans = exporter.getFinishedSpans();
  expect(new Set(spans.map((span) => span.spanContext().traceId)).size).toBe(1);
  expect(
    spans
      .filter((span) => span.name === "notifications.process")
      .map((span) => span.status.code),
  ).toEqual([SpanStatusCode.ERROR, SpanStatusCode.UNSET]);
  const published = spans.find(
    (span) => span.name === "notifications.publish",
  )!;
  expect(
    spans
      .filter((span) => span.name === "notifications.process")
      .every(
        (span) =>
          span.parentSpanContext?.spanId === published.spanContext().spanId,
      ),
  ).toBe(true);
  queue.close();
});
it("ignores malformed remote trace context", async () => {
  await withSpan(
    "fresh",
    async () => undefined,
    {},
    extractTraceContext({ traceparent: "bad" }),
  );
  expect(exporter.getFinishedSpans()[0].parentSpanContext).toBeUndefined();
});
it("decodes collector authorization headers and rejects malformed configuration", () => {
  expect(telemetryHeaders("Authorization=Bearer%20token,x-key=a%3Db")).toEqual({
    Authorization: "Bearer token",
    "x-key": "a=b",
  });
  expect(() => telemetryHeaders("bad")).toThrow();
  expect(() => telemetryHeaders("key=%invalid")).toThrow();
});

it("keeps application work successful when the exporter rejects telemetry", async () => {
  const send = vi
    .spyOn(exporter, "export")
    .mockImplementation((_spans, callback) =>
      callback({ code: 1, error: new Error("Collector unavailable") }),
    );
  try {
    expect(await withSpan("collector.down", async () => "booking saved")).toBe(
      "booking saved",
    );
  } finally {
    send.mockRestore();
  }
});
