import { describe, expect, it } from "vitest";
import {
  bookingQuerySchema,
  createBookingSchema,
  updateStatusSchema,
} from "@/lib/domain/validation";
const input = {
  patientName: "Asha Demo",
  phone: "+919000000000",
  pickup: { latitude: 17.43, longitude: 78.4 },
  destinationHospital: "Demo Hospital",
  priority: "critical",
};
describe("request validation", () => {
  it("accepts and trims valid input", () => {
    expect(
      createBookingSchema.parse({ ...input, patientName: " Asha Demo " })
        .patientName,
    ).toBe("Asha Demo");
  });
  it.each([
    { ...input, phone: "123" },
    { ...input, patientName: " " },
    { ...input, destinationHospital: "" },
    { ...input, pickup: { latitude: 91, longitude: 78 } },
    { ...input, pickup: { latitude: 17, longitude: -181 } },
    { ...input, priority: "emergency" },
    { ...input, status: "completed" },
    { ...input, pickup: { latitude: "17", longitude: 78 } },
  ])("rejects invalid input %j", (value) => {
    expect(createBookingSchema.safeParse(value).success).toBe(false);
  });
  it("applies pagination defaults", () => {
    expect(bookingQuerySchema.parse({})).toEqual({ page: 1, pageSize: 12 });
  });
  it.each([
    { page: "0" },
    { pageSize: "101" },
    { page: "1.5" },
    { status: "invalid" },
    { priority: "invalid" },
  ])("rejects invalid filters %j", (value) => {
    expect(bookingQuerySchema.safeParse(value).success).toBe(false);
  });
  it("does not allow unknown fields in a status request", () => {
    expect(
      updateStatusSchema.safeParse({
        status: "completed",
        assignedAmbulance: "bad",
      }).success,
    ).toBe(false);
  });
});
