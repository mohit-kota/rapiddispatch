import { logger } from "@/server/observability/logger";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { apiError, route } from "@/server/http";
import { AppError } from "@/lib/domain/errors";
afterEach(() => {
  vi.restoreAllMocks();
});
describe("central API error handling", () => {
  it("returns field-level validation errors", async () => {
    const result = z
      .object({ name: z.string().min(2) })
      .safeParse({ name: "" });
    if (result.success) throw new Error("Expected validation failure");
    const response = apiError(result.error, "request-1");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      requestId: "request-1",
      details: [{ field: "name" }],
    });
    expect(response.headers.get("X-Request-ID")).toBe("request-1");
  });
  it.each([400, 404, 409])(
    "preserves application error status %i",
    async (status) => {
      expect(apiError(new AppError(status, "Demo error")).status).toBe(status);
    },
  );
  it.each([
    ["P2002", 409],
    ["P2034", 409],
    ["P2025", 404],
    ["P2024", 503],
    ["P2028", 503],
    ["P2010", 500],
  ] as const)(
    "maps Prisma %s to %i without exposing internals",
    async (code, status) => {
      vi.spyOn(logger, "error").mockImplementation(() => {});
      const error = new Prisma.PrismaClientKnownRequestError(
        "database-password-must-not-leak",
        { code, clientVersion: "7" },
      );
      const response = apiError(error);
      expect(response.status).toBe(status);
      expect(JSON.stringify(await response.json())).not.toContain(
        "database-password",
      );
    },
  );
  it("returns 400 for malformed JSON", () => {
    expect(apiError(new SyntaxError("bad JSON")).status).toBe(400);
  });
  it("correlates unexpected failures with a request ID and logs the exception", async () => {
    const log = vi.spyOn(logger, "error").mockImplementation(() => {});
    const response = await route(async () => {
      throw new Error("secret SQL details");
    })();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.requestId).toBe(response.headers.get("X-Request-ID"));
    expect(body.error).not.toContain("SQL");
    expect(log).toHaveBeenCalled();
  });
  it("adds a request ID to successful responses", async () => {
    const response = await route(async () => Response.json({ ok: true }))();
    expect(response.headers.get("X-Request-ID")).toBeTruthy();
  });
});
