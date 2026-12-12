import { logger } from "@/server/observability/logger";
import { describe, expect, it, vi } from "vitest";
import { InMemoryQueue, type NotificationEvent } from "@/server/queue/queue";
import { consumeNotifications, smsText } from "@/server/queue/consumer";
const event: NotificationEvent = {
  id: "10000000-0000-4000-8000-000000000001",
  bookingId: "20000000-0000-4000-8000-000000000001",
  type: "booking.assigned",
  patientName: "Asha Demo",
  phone: "+919000000000",
  vehicleNumber: "DEMO-1",
};
describe("notification queue and consumer", () => {
  it("publishes and consumes a patient notification once", async () => {
    const queue = new InMemoryQueue();
    const log = vi.fn();
    await queue.publish(event);
    expect(await consumeNotifications(queue, log)).toBe(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("DEMO-1"));
    expect(await consumeNotifications(queue, log)).toBe(0);
  });
  it("retains the event when the handler fails", async () => {
    const queue = new InMemoryQueue();
    await queue.publish(event);
    await expect(
      queue.consume(async () => {
        throw new Error("SMS service down");
      }),
    ).rejects.toThrow("SMS service down");
    expect(await consumeNotifications(queue, vi.fn())).toBe(1);
  });
  it("honours a batch limit", async () => {
    const queue = new InMemoryQueue();
    await queue.publish(event);
    await queue.publish({
      ...event,
      id: "30000000-0000-4000-8000-000000000001",
    });
    expect(await queue.consume(async () => {}, 1)).toBe(1);
    expect(await queue.consume(async () => {})).toBe(1);
  });
  it("formats completion messages", () => {
    expect(smsText({ ...event, type: "booking.completed" })).toContain(
      "trip is complete",
    );
  });
});

it("writes the worker's default notification log without recipient details", async () => {
  const log = vi.spyOn(logger, "info").mockImplementation(() => undefined);
  try {
    const queue = new InMemoryQueue();
    await queue.publish(event);
    expect(await consumeNotifications(queue)).toBe(1);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: event.id,
        bookingId: event.bookingId,
        to: "[REDACTED]",
      }),
      "notification.simulated",
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(event.patientName);
    expect(JSON.stringify(log.mock.calls)).not.toContain(event.phone);
  } finally {
    log.mockRestore();
  }
});
