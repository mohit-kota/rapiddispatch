import { z } from "zod";
import { bookingStatuses, priorities } from "./types";

export const createBookingSchema = z
  .object({
    patientName: z
      .string()
      .trim()
      .min(2, "Enter a patient name with at least 2 characters.")
      .max(100, "Keep the patient name within 100 characters."),
    phone: z
      .string()
      .trim()
      .regex(
        /^\+?[1-9]\d{9,14}$/,
        "Enter a valid phone number (10–15 digits, optional +).",
      ),
    pickup: z
      .object({
        latitude: z
          .number({ error: "Enter a pickup latitude." })
          .min(-90, "Latitude must be between -90 and 90.")
          .max(90, "Latitude must be between -90 and 90."),
        longitude: z
          .number({ error: "Enter a pickup longitude." })
          .min(-180, "Longitude must be between -180 and 180.")
          .max(180, "Longitude must be between -180 and 180."),
      })
      .strict(),
    pickupLabel: z.string().trim().max(150).default(""),
    destinationHospital: z
      .string()
      .trim()
      .min(2, "Enter a destination hospital with at least 2 characters.")
      .max(150, "Keep the hospital name within 150 characters."),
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
