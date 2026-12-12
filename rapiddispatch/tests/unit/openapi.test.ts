import { describe, expect, it } from "vitest";
import { openApiDocument } from "@/lib/openapi/document";
import { createBookingSchema } from "@/lib/domain/validation";

describe("OpenAPI contract", () => {
  it("documents every required operation and the bonus reporting endpoint", () => {
    for (const path of [
      "/bookings",
      "/bookings/{id}",
      "/bookings/{id}/assign",
      "/bookings/{id}/status",
      "/ambulances",
      "/reports/daily",
    ])
      expect(openApiDocument.paths).toHaveProperty(path);
  });
  it("uses the shared creation schema so required fields cannot drift", () => {
    const document = JSON.parse(JSON.stringify(openApiDocument));
    expect(document.components.schemas.CreateBooking.required).toEqual([
      "patientName",
      "phone",
      "pickup",
      "destinationHospital",
      "priority",
    ]);
    expect(createBookingSchema.safeParse({}).success).toBe(false);
    expect(document.components.schemas.Booking.properties).toHaveProperty(
      "etaMinutes",
    );
  });
  it("marks the internal relay as authenticated without embedding credentials", () => {
    expect(
      openApiDocument.paths?.["/internal/notifications"]?.get?.security,
    ).toEqual([{ CronSecret: [] }]);
    expect(JSON.stringify(openApiDocument)).not.toContain(
      "local-development-retry-secret",
    );
  });
});
