import type { Booking, BookingList } from "@/lib/domain/types";
export const booking: Booking = {
  id: "10000000-0000-4000-8000-000000000001",
  patientName: "Frontend Demo",
  phone: "+919000000000",
  pickup: { latitude: 17.43, longitude: 78.4 },
  pickupLabel: "Jubilee Hills",
  destinationHospital: "Demo Hospital",
  priority: "critical",
  status: "requested",
  assignedAmbulance: null,
  distanceKm: null,
  etaMinutes: null,
  createdAt: "2026-12-12T00:00:00.000Z",
  updatedAt: "2026-12-12T00:00:00.000Z",
  history: [{ status: "requested", changedAt: "2026-12-12T00:00:00.000Z" }],
};
export const bookingList: BookingList = {
  data: [booking],
  pagination: { page: 1, pageSize: 6, total: 1, totalPages: 1 },
};
