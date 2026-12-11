import { AppError } from "./errors";
import type { BookingStatus } from "./types";

export const nextStatus: Partial<Record<BookingStatus, BookingStatus>> = {
  requested: "assigned",
  assigned: "en_route",
  en_route: "at_pickup",
  at_pickup: "to_hospital",
  to_hospital: "completed",
};
export const statusLabels: Record<BookingStatus, string> = {
  requested: "Requested",
  assigned: "Assigned",
  en_route: "En route",
  at_pickup: "At pickup",
  to_hospital: "To hospital",
  completed: "Completed",
  cancelled: "Cancelled",
};
export function canCancel(status: BookingStatus): boolean {
  return ["requested", "assigned", "en_route", "at_pickup"].includes(status);
}
export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  const valid = to === "cancelled" ? canCancel(from) : nextStatus[from] === to;
  if (!valid)
    throw new AppError(409, `Cannot move a booking from ${from} to ${to}.`);
}
