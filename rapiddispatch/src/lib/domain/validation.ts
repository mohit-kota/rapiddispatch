import { z } from "zod";
import { bookingStatuses, priorities } from "./types";

export const createBookingSchema = z
  .object({
    patientName: z.string().trim().min(2).max(100),
    phone: z
      .string()
      .trim()
      .regex(
        /^\+?[1-9]\d{9,14}$/,
        "Enter a valid phone number (10–15 digits, optional +).",
      ),
    pickup: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
      .strict(),
    pickupLabel: z.string().trim().max(150).default(""),
    destinationHospital: z.string().trim().min(2).max(150),
    priority: z.enum(priorities),
  })
  .strict();
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export const updateStatusSchema = z
  .object({ status: z.enum(bookingStatuses) })
  .strict();
export const bookingQuerySchema = z.object({
  status: z.enum([...bookingStatuses, "active"]).optional(),
  priority: z.enum(priorities).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});
export type BookingQuery = z.infer<typeof bookingQuerySchema>;
export const idSchema = z.uuid();
