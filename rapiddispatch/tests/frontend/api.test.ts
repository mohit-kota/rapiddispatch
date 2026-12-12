import { describe, expect, it, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
describe("shared frontend HTTP errors", () => {
  it("returns a successful JSON body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ ok: true })),
    );
    expect(await api("/health")).toEqual({ ok: true });
  });
  it("preserves field errors and the request ID", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: "Invalid phone",
            details: [{ field: "phone", message: "Invalid" }],
            requestId: "request-1",
          },
          { status: 400 },
        ),
      ),
    );
    await expect(api("/bookings")).rejects.toMatchObject({
      message: "Invalid phone",
      requestId: "request-1",
      details: [{ field: "phone", message: "Invalid" }],
    });
  });
  it("turns network failures into a useful message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    await expect(api("/bookings")).rejects.toThrow(
      "Could not connect to dispatch",
    );
  });
  it("does not display raw HTML from an upstream failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("<html>Bad Gateway</html>", { status: 502 }),
        ),
    );
    await expect(api("/bookings")).rejects.toBeInstanceOf(ApiError);
    await expect(api("/bookings")).rejects.toThrow("unexpected response");
  });
  it("preserves intentional aborts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError")),
    );
    await expect(api("/bookings")).rejects.toMatchObject({
      name: "AbortError",
    });
  });
  it("handles a malformed JSON error envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(null, { status: 500 })),
    );
    await expect(api("/bookings")).rejects.toThrow(
      "Request failed. Please try again.",
    );
  });
});
