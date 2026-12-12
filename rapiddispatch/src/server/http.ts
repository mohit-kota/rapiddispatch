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
  if (status >= 500) console.error("API request failed", { requestId, error });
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
    try {
      const response = await handler(...args);
      response.headers.set("X-Request-ID", requestId);
      return response;
    } catch (error) {
      return apiError(error, requestId);
    }
  };
}
