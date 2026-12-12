import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingCard } from "@/components/dispatch/booking-card";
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
      <BookingCard
        booking={{ ...booking, status }}
        pending={false}
        onAction={action}
        onDetails={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(action).toHaveBeenCalledWith(booking.id, next);
  });
  it.each(["completed", "cancelled"] as BookingStatus[])(
    "has no state-changing action after %s",
    (status) => {
      const action = vi.fn();
      const details = vi.fn();
      render(
        <BookingCard
          booking={{ ...booking, status }}
          pending={false}
          onAction={action}
          onDetails={details}
        />,
      );
      expect(
        screen.queryByRole("button", {
          name: /Assign nearest|Start response|Complete trip/,
        }),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "View trip" }));
      expect(details).toHaveBeenCalled();
      expect(action).not.toHaveBeenCalled();
    },
  );
  it("disables the action while a mutation is pending", () => {
    render(
      <BookingCard
        booking={booking}
        pending
        onAction={vi.fn()}
        onDetails={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Assign nearest" }),
    ).toBeDisabled();
  });
});
