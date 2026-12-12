import { z } from "zod";

export const notificationEventSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  type: z.enum(["booking.assigned", "booking.completed"]),
  patientName: z.string(),
  phone: z.string(),
  vehicleNumber: z.string(),
  traceContext: z
    .object({
      traceparent: z.string().max(256),
      tracestate: z.string().max(512).optional(),
    })
    .optional(),
});
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
export type NotificationHandler = (event: NotificationEvent) => Promise<void>;

export interface NotificationQueue {
  publish(event: NotificationEvent): Promise<void>;
  consume(handler: NotificationHandler, limit?: number): Promise<number>;
}

export class InMemoryQueue implements NotificationQueue {
  private events: NotificationEvent[] = [];
  async publish(event: NotificationEvent): Promise<void> {
    this.events.push(event);
  }
  async consume(handler: NotificationHandler, limit = 25): Promise<number> {
    let processed = 0;
    while (this.events.length && processed < limit) {
      await handler(this.events[0]);
      this.events.shift();
      processed++;
    }
    return processed;
  }
}
