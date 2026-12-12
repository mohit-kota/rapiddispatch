import {
  context,
  propagation,
  ROOT_CONTEXT,
  SpanStatusCode,
  trace,
  type Context,
  type Span,
  type SpanOptions,
} from "@opentelemetry/api";
import { errorMetadata } from "./errors";

export function recordFailure(span: Span, error: unknown): void {
  const details = errorMetadata(error);
  span.setStatus({ code: SpanStatusCode.ERROR });
  span.setAttribute("error.type", details.code ?? details.type);
  span.recordException({
    name: details.type,
    message: "Operation failed",
    stack: details.stack,
  });
}
export async function withSpan<T>(
  name: string,
  work: (span: Span) => Promise<T> | T,
  options: SpanOptions = {},
  parent: Context = context.active(),
): Promise<T> {
  return trace
    .getTracer("rapiddispatch")
    .startActiveSpan(name, options, parent, async (span) => {
      try {
        return await work(span);
      } catch (error) {
        recordFailure(span, error);
        throw error;
      } finally {
        span.end();
      }
    });
}
export type TraceContext = { traceparent: string; tracestate?: string };
export function captureTraceContext(): TraceContext | undefined {
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  if (!carrier.traceparent) return undefined;
  return {
    traceparent: carrier.traceparent,
    ...(carrier.tracestate && { tracestate: carrier.tracestate }),
  };
}
export function extractTraceContext(carrier?: TraceContext): Context {
  return propagation.extract(ROOT_CONTEXT, carrier ?? {});
}
