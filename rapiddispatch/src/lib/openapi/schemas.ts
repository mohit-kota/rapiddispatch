import { z } from "zod";
import { bookingStatuses, priorities } from "@/lib/domain/types";

const location = z.object({ latitude: z.number(), longitude: z.number() });
export const ambulanceSchema = location.extend({
  id: z.uuid(),
  vehicleNumber: z.string(),
  type: z.enum(["BLS", "ALS"]),
  status: z.enum(["available", "busy"]),
});
export const bookingSchema = z.object({
  id: z.uuid(),
  patientName: z.string(),
  phone: z.string(),
  pickup: location,
  pickupLabel: z.string(),
  destinationHospital: z.string(),
  priority: z.enum(priorities),
  status: z.enum(bookingStatuses),
  assignedAmbulance: ambulanceSchema.nullable(),
  distanceKm: z.number().nonnegative().nullable(),
  etaMinutes: z.number().int().positive().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  history: z.array(
    z.object({
      status: z.enum(bookingStatuses),
      changedAt: z.iso.datetime({ offset: true }),
    }),
  ),
});
export const bookingListSchema = z.object({
  data: z.array(bookingSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  }),
});
const counts = z.object(
  Object.fromEntries(
    bookingStatuses.map((status) => [status, z.number().int().nonnegative()]),
  ) as Record<(typeof bookingStatuses)[number], z.ZodNumber>,
);
export const summarySchema = z.object({
  counts,
  criticalActive: z.number().int().nonnegative(),
  availableAmbulances: z.number().int().nonnegative(),
  totalAmbulances: z.number().int().nonnegative(),
  averagePickupMinutes: z.number().nonnegative().nullable(),
});
export const dailySummarySchema = z.object({
  date: z.iso.date(),
  timezone: z.literal("Asia/Kolkata"),
  bookingsPerStatus: counts,
  totalBookings: z.number().int().nonnegative(),
  averagePickupMinutes: z.number().nonnegative().nullable(),
});
export const errorSchema = z.object({
  error: z.string(),
  requestId: z.string().optional(),
  details: z
    .array(z.object({ field: z.string(), message: z.string() }))
    .optional(),
});
