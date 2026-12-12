import { logger } from "../observability/logger";
import type { NotificationEvent, NotificationQueue } from "./queue";

export function smsText(event: NotificationEvent): string {
  if (event.type === "booking.assigned") {
    return `Hi ${event.patientName}, ambulance ${event.vehicleNumber} has been assigned to your booking.`;
  }
  return `Hi ${event.patientName}, your ambulance trip is complete. Thank you for choosing RED.Health.`;
}
export async function consumeNotifications(
  queue: NotificationQueue,
  log: (text: string) => void = (text) =>
    logger.info(JSON.parse(text), "notification.simulated"),
): Promise<number> {
  return queue.consume(async (event) => {
    notifyPatient(event, log);
  });
}

export function notifyPatient(
  event: NotificationEvent,
  log: (text: string) => void = (text) =>
    logger.info(JSON.parse(text), "notification.simulated"),
): void {
  log(
    JSON.stringify({
      eventId: event.id,
      bookingId: event.bookingId,
      to: "[REDACTED]",
      message: smsText({ ...event, patientName: "[REDACTED]" }),
    }),
  );
}
