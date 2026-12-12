import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BookingRow } from "@/components/dispatch/booking-row";
import { booking } from "./fixtures";
it("selects a trip without changing its status", () => {
  const details = vi.fn();
  render(
    <ul>
      <BookingRow
        booking={booking}
        selected
        pending={false}
        onDetails={details}
      />
    </ul>,
  );
  const row = screen.getByRole("button", {
    name: `View booking for ${booking.patientName}`,
  });
  expect(row).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Requested")).toBeVisible();
  expect(screen.getByText("Unassigned")).toBeVisible();
  fireEvent.click(row);
  expect(details).toHaveBeenCalledWith(booking);
});
it("shows the assigned vehicle and busy state", () => {
  render(
    <ul>
      <BookingRow
        booking={{
          ...booking,
          status: "assigned",
          assignedAmbulance: {
            id: "vehicle",
            vehicleNumber: "DEMO-1",
            type: "ALS",
            status: "busy",
            latitude: 17.4,
            longitude: 78.4,
          },
        }}
        selected={false}
        pending
        onDetails={vi.fn()}
      />
    </ul>,
  );
  expect(screen.getByText("DEMO-1")).toBeVisible();
  expect(screen.getByRole("button")).toHaveAttribute("aria-busy", "true");
});
