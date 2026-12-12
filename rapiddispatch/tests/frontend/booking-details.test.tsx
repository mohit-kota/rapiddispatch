import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingDetails } from "@/components/dispatch/booking-details";
import type { BookingStatus } from "@/lib/domain/types";
import { booking } from "./fixtures";
describe("trip details", () => {
  it.each([
    "requested",
    "assigned",
    "en_route",
    "at_pickup",
  ] as BookingStatus[])("offers cancellation from %s", (status) => {
    render(
      <BookingDetails
        booking={{ ...booking, status }}
        pending={false}
        onClose={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(
      screen.getByRole("heading", { name: "Cancel this booking?" }),
    ).toBeVisible();
  });
  it.each(["to_hospital", "completed", "cancelled"] as BookingStatus[])(
    "does not offer cancellation from %s",
    (status) => {
      render(
        <BookingDetails
          booking={{ ...booking, status }}
          pending={false}
          onClose={vi.fn()}
          onCancel={vi.fn()}
        />,
      );
      expect(
        screen.queryByRole("button", { name: "Cancel booking" }),
      ).not.toBeInTheDocument();
    },
  );
  it("identifies the ETA as a demo estimate", () => {
    render(
      <BookingDetails
        booking={{ ...booking, etaMinutes: 6 }}
        pending={false}
        onClose={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Estimated arrival at assignment: 6 min"),
    ).toBeVisible();
    expect(
      screen.getByText(/Actual traffic and road conditions are not included/),
    ).toBeVisible();
  });
});
