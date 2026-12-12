import { AsyncLocalStorage } from "node:async_hooks";
import pino, { type DestinationStream } from "pino";
import { context, isSpanContextValid, trace } from "@opentelemetry/api";
import { errorMetadata } from "./errors";

export const requestContext = new AsyncLocalStorage<{ requestId: string }>();
export function createLogger(destination?: DestinationStream) {
  return pino(
    {
      level: process.env.LOG_LEVEL ?? "info",
      base: undefined,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (level) => ({ level }) },
      serializers: { err: errorMetadata },
      redact: [
        "phone",
        "to",
        "patientName",
        "password",
        "token",
        "authorization",
        "headers.authorization",
        "headers.cookie",
        "*.phone",
        "*.patientName",
        "*.password",
        "*.token",
      ],
      mixin() {
        const span = trace.getSpan(context.active())?.spanContext();
        return {
          service: process.env.OTEL_SERVICE_NAME ?? "rapiddispatch-api",
          ...requestContext.getStore(),
          ...(span &&
            isSpanContextValid(span) && {
              traceId: span.traceId,
              spanId: span.spanId,
              traceSampled: (span.traceFlags & 1) === 1,
            }),
        };
      },
    },
    destination,
  );
}
export const logger = createLogger();
