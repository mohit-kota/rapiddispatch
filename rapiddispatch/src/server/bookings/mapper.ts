import type { Prisma } from "@/generated/prisma/client";
import type { Ambulance, Booking, BookingStatus } from "@/lib/domain/types";

export const bookingInclude = {
  assignedAmbulance: true,
  history: { orderBy: { id: "asc" } },
} satisfies Prisma.BookingInclude;
type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function toAmbulance(
  row: Prisma.AmbulanceGetPayload<object>,
): Ambulance {
  return {
    ...row,
    type: row.type as Ambulance["type"],
    status: row.status as Ambulance["status"],
  };
}
export function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    patientName: row.patientName,
    phone: row.phone,
    pickup: { latitude: row.pickupLatitude, longitude: row.pickupLongitude },
    pickupLabel: row.pickupLabel,
    destinationHospital: row.destinationHospital,
    priority: row.priority as Booking["priority"],
    status: row.status as BookingStatus,
    assignedAmbulance: row.assignedAmbulance
      ? toAmbulance(row.assignedAmbulance)
      : null,
    distanceKm: row.distanceKm,
    etaMinutes: row.etaMinutes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    history: row.history.map((change) => ({
      status: change.status as BookingStatus,
      changedAt: change.changedAt.toISOString(),
    })),
  };
}
