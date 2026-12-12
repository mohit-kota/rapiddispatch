export const bookingStatuses = [
  "requested",
  "assigned",
  "en_route",
  "at_pickup",
  "to_hospital",
  "completed",
  "cancelled",
] as const;
export const priorities = ["critical", "urgent", "normal"] as const;
export type BookingStatus = (typeof bookingStatuses)[number];
export type Priority = (typeof priorities)[number];
export type Location = { latitude: number; longitude: number };

export type Ambulance = Location & {
  id: string;
  vehicleNumber: string;
  type: "BLS" | "ALS";
  status: "available" | "busy";
};
export type StatusChange = { status: BookingStatus; changedAt: string };
export type Booking = {
  id: string;
  patientName: string;
  phone: string;
  pickup: Location;
  pickupLabel: string;
  destinationHospital: string;
  priority: Priority;
  status: BookingStatus;
  assignedAmbulance: Ambulance | null;
  distanceKm: number | null;
  etaMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  history: StatusChange[];
};
export type BookingList = {
  data: Booking[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};
export type DispatchSummary = {
  counts: Record<BookingStatus, number>;
  criticalActive: number;
  availableAmbulances: number;
  totalAmbulances: number;
  averagePickupMinutes: number | null;
};

export type DailySummary = {
  date: string;
  timezone: "Asia/Kolkata";
  bookingsPerStatus: Record<BookingStatus, number>;
  totalBookings: number;
  averagePickupMinutes: number | null;
};
