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
        open
        booking={{ ...booking, status }}
        pending={false}
        onClose={vi.fn()}
        onAction={vi.fn()}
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
          open
          booking={{ ...booking, status }}
          pending={false}
          onClose={vi.fn()}
          onAction={vi.fn()}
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
        open
        booking={{
          ...booking,
          status: "assigned",
          etaMinutes: 6,
          assignedAmbulance: {
            id: "vehicle",
            vehicleNumber: "DEMO-1",
            type: "ALS",
            status: "busy",
            latitude: 17.4,
            longitude: 78.4,
          },
        }}
        pending={false}
        onClose={vi.fn()}
        onAction={vi.fn()}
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

it("offers assignment in the selected trip panel", () => {
  const action = vi.fn();
  render(
    <BookingDetails
      open
      booking={booking}
      pending={false}
      onClose={vi.fn()}
      onAction={action}
      onCancel={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Assign nearest" }));
  expect(action).toHaveBeenCalledWith(booking.id, undefined);
  expect(
    screen.getByText("ALS preferred for critical requests."),
  ).toBeVisible();
});
it("keeps the cancellation confirmation open when the mutation fails", async () => {
  render(
    <BookingDetails
      open
      booking={booking}
      pending={false}
      onClose={vi.fn()}
      onAction={vi.fn()}
      onCancel={vi.fn().mockResolvedValue(false)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect(
    await screen.findByRole("heading", { name: "Cancel this booking?" }),
  ).toBeVisible();
});
it("keeps details hidden until opened, then supports closing the sheet", () => {
  const onClose = vi.fn();
  const props = {
    booking,
    pending: false,
    onClose,
    onAction: vi.fn(),
    onCancel: vi.fn(),
  };
  const { rerender } = render(<BookingDetails {...props} open={false} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByTestId("trip-details")).not.toBeInTheDocument();
  rerender(<BookingDetails {...props} open />);
  expect(screen.getByRole("dialog", { name: "Trip details" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Assign nearest" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalledOnce();
});
