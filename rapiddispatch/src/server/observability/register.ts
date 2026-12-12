import { registerOTel, OTLPHttpJsonTraceExporter } from "@vercel/otel";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { logger } from "./logger";

let processor: BatchSpanProcessor | undefined;
export function telemetryHeaders(value = ""): Record<string, string> {
  return Object.fromEntries(
    value
      .split(",")
      .filter(Boolean)
      .map((entry) => {
        const equals = entry.indexOf("=");
        if (equals < 1)
          throw new Error(
            "OTEL_EXPORTER_OTLP_HEADERS must contain key=value pairs",
          );
        return [
          entry.slice(0, equals).trim(),
          decodeURIComponent(entry.slice(equals + 1).trim()),
        ];
      }),
  );
}
export function registerTracing(serviceName: string): void {
  process.env.OTEL_SERVICE_NAME ??= serviceName;
  if (processor || process.env.OTEL_SDK_DISABLED === "true") return;
  const endpoint =
    process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ??
    (process.env.OTEL_EXPORTER_OTLP_ENDPOINT
      ? `${process.env.OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/$/, "")}/v1/traces`
      : undefined);
  if (!endpoint) return;
  processor = new BatchSpanProcessor(
    new OTLPHttpJsonTraceExporter({
      url: endpoint,
      headers: telemetryHeaders(process.env.OTEL_EXPORTER_OTLP_HEADERS),
      timeoutMillis: 2000,
    }),
    {
      scheduledDelayMillis: 1000,
      exportTimeoutMillis: 2500,
      maxQueueSize: 512,
      maxExportBatchSize: 64,
    },
  );
  // @vercel/otel 2.3 treats a non-empty "false" disable flag as truthy.
  if (process.env.OTEL_SDK_DISABLED === "false")
    delete process.env.OTEL_SDK_DISABLED;
  registerOTel({
    serviceName,
    attributes: {
      "cloud.provider": process.env.VERCEL ? "vercel" : "other",
      "deployment.environment.name": process.env.VERCEL_ENV ?? "local",
    },
    spanProcessors: [processor],
    instrumentations: [],
    propagators: ["tracecontext"],
    flushTimeoutMillis: 3000,
  });
  logger.info("tracing.started");
}
export async function flushTracing(): Promise<void> {
  try {
    await processor?.forceFlush();
  } catch (err) {
    logger.warn({ err }, "tracing.flush_failed");
  }
}
export async function shutdownTracing(): Promise<void> {
  try {
    await processor?.shutdown();
  } catch (err) {
    logger.warn({ err }, "tracing.shutdown_failed");
  }
}
