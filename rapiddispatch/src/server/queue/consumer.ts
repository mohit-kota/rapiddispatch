import type { NotificationEvent, NotificationQueue } from "./queue";

export function smsText(event: NotificationEvent): string {
  if (event.type === "booking.assigned") {
    return `Hi ${event.patientName}, ambulance ${event.vehicleNumber} has been assigned to your booking.`;
  }
  return `Hi ${event.patientName}, your ambulance trip is complete. Thank you for choosing RED.Health.`;
}
export async function consumeNotifications(
  queue: NotificationQueue,
  log = console.info,
): Promise<number> {
  return queue.consume(async (event) => {
    notifyPatient(event, log);
  });
}

export function notifyPatient(
  event: NotificationEvent,
  log = console.info,
): void {
  log(
    JSON.stringify({
      eventId: event.id,
      to: event.phone,
      message: smsText(event),
    }),
  );
}
