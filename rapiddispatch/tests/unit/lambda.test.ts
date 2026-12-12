import { logger } from "@/server/observability/logger";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handler } from "@/server/queue/lambda";
const event = {
  id: "10000000-0000-4000-8000-000000000001",
  bookingId: "20000000-0000-4000-8000-000000000001",
  type: "booking.completed",
  patientName: "Lambda Demo",
  phone: "+919000000000",
  vehicleNumber: "DEMO-1",
};
afterEach(() => {
  vi.restoreAllMocks();
});
describe("SQS-triggered Lambda consumer", () => {
  it("logs valid events and returns only the failed message IDs", async () => {
    const log = vi.spyOn(logger, "info").mockImplementation(() => {});
    vi.spyOn(logger, "error").mockImplementation(() => {});
    expect(
      await handler({
        Records: [
          { messageId: "good", body: JSON.stringify(event) },
          { messageId: "malformed", body: "bad-json" },
          { messageId: "invalid", body: "{}" },
        ],
      }),
    ).toEqual({
      batchItemFailures: [
        { itemIdentifier: "malformed" },
        { itemIdentifier: "invalid" },
      ],
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("trip is complete"),
      }),
      "notification.simulated",
    );
  });
  it("reports a failed notification for retry", async () => {
    vi.spyOn(logger, "info").mockImplementation(() => {
      throw new Error("Logging failed");
    });
    vi.spyOn(logger, "error").mockImplementation(() => {});
    expect(
      await handler({
        Records: [{ messageId: "retry", body: JSON.stringify(event) }],
      }),
    ).toEqual({ batchItemFailures: [{ itemIdentifier: "retry" }] });
  });
});
