import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { logger, requestContext } from "./observability/logger";
import { recordFailure, withSpan } from "./observability/tracing";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/domain/errors";

export function apiError(
  error: unknown,
  requestId: string = randomUUID(),
): NextResponse {
  let status = 500;
  let message = "Something went wrong. Please try again.";
  let details: { field: string; message: string }[] | undefined;
  if (error instanceof ZodError) {
    status = 400;
    message = "Please check your input.";
    details = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
  } else if (error instanceof SyntaxError) {
    status = 400;
    message = "Request body must be valid JSON.";
  } else if (error instanceof AppError) {
    status = error.status;
    message = error.message;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "P2034") {
      status = 409;
      message =
        "This booking changed while you were working. Refresh and try again.";
    } else if (error.code === "P2025") {
      status = 404;
      message = "The requested record was not found.";
    } else if (["P1001", "P1002", "P2024", "P2028"].includes(error.code)) {
      status = 503;
      message =
        "Dispatch is temporarily unavailable. Please try again shortly.";
    }
  } else if (error instanceof Prisma.PrismaClientInitializationError) {
    status = 503;
    message = "Dispatch is temporarily unavailable. Please try again shortly.";
  }
  if (status >= 500) {
    logger.error({ requestId, err: error, status }, "http.request_failed");
    const span = trace.getSpan(context.active());
    if (span) recordFailure(span, error);
  }
  return NextResponse.json(
    { error: message, ...(details && { details }), requestId },
    { status, headers: { "X-Request-ID": requestId } },
  );
}
export function route<T extends unknown[]>(
  handler: (...args: T) => Promise<Response>,
) {
  return async (...args: T): Promise<Response> => {
    const requestId = randomUUID();
    const request = args[0] instanceof Request ? args[0] : undefined;
    const method = request?.method ?? "INTERNAL";
    const path = request
      ? new URL(request.url).pathname.replace(/(\/bookings\/)[^/]+/, "$1[id]")
      : "internal";
    return requestContext.run({ requestId }, () =>
      withSpan(
        `api ${method} ${path}`,
        async (span) => {
          const started = performance.now();
          let response: Response;
          try {
            response = await handler(...args);
          } catch (error) {
            response = apiError(error, requestId);
          }
          response.headers.set("X-Request-ID", requestId);
          const traceId = trace
            .getSpan(context.active())
            ?.spanContext().traceId;
          if (traceId && traceId !== "0".repeat(32))
            response.headers.set("X-Trace-ID", traceId);
          span.setAttribute("http.response.status_code", response.status);
          if (response.status >= 500)
            span.setStatus({ code: SpanStatusCode.ERROR });
          const fields = {
            method,
            route: path,
            status: response.status,
            durationMs: Math.round((performance.now() - started) * 100) / 100,
          };
          if (response.status >= 500)
            logger.error(fields, "http.request_completed");
          else if (response.status >= 400)
            logger.warn(fields, "http.request_completed");
          else logger.info(fields, "http.request_completed");
          return response;
        },
        {
          attributes: {
            "http.request.method": method,
            "http.route": path,
            "request.id": requestId,
          },
        },
      ),
    );
  };
}
