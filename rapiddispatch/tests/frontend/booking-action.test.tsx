import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingAction } from "@/components/dispatch/booking-action";
import type { BookingStatus } from "@/lib/domain/types";
import { booking } from "./fixtures";
describe("booking actions", () => {
  it.each([
    ["requested", "Assign nearest", undefined],
    ["assigned", "Start response", "en_route"],
    ["en_route", "Arrived at pickup", "at_pickup"],
    ["at_pickup", "Depart for hospital", "to_hospital"],
    ["to_hospital", "Complete trip", "completed"],
  ] as const)("offers only the next action from %s", (status, label, next) => {
    const action = vi.fn();
    render(
      <BookingAction
        booking={{ ...booking, status }}
        pending={false}
        onAction={action}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(action).toHaveBeenCalledWith(booking.id, next);
  });
  it.each(["completed", "cancelled"] as BookingStatus[])(
    "has no state-changing action after %s",
    (status) => {
      render(
        <BookingAction
          booking={{ ...booking, status }}
          pending={false}
          onAction={vi.fn()}
        />,
      );
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );
  it("disables the action while a mutation is pending", () => {
    render(<BookingAction booking={booking} pending onAction={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Assign nearest" }),
    ).toBeDisabled();
  });
});
