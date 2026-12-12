import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingBoard } from "@/components/dispatch/booking-board";
import { bookingList } from "./fixtures";
const props = () => ({
  view: "dispatch" as const,
  bookings: bookingList,
  status: "active",
  priority: "all",
  page: 1,
  pending: new Set<string>(),
  setStatus: vi.fn(),
  setPriority: vi.fn(),
  setPage: vi.fn(),
  selectedId: bookingList.data[0].id,
  onDetails: vi.fn(),
  onRefresh: vi.fn(),
});
describe("booking board filters and pagination", () => {
  it("resets pagination when filtering by status", () => {
    const handlers = props();
    render(<BookingBoard {...handlers} />);
    fireEvent.click(screen.getByRole("button", { name: "Requested" }));
    expect(handlers.setStatus).toHaveBeenCalledWith("requested");
    expect(handlers.setPage).toHaveBeenCalledWith(1);
  });
  it("disables pagination controls at the boundaries", () => {
    render(<BookingBoard {...props()} />);
    expect(
      screen.getByRole("button", { name: "Previous page" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
  it("lets the dispatcher recover when a previously populated page becomes empty", () => {
    const handlers = props();
    render(
      <BookingBoard
        {...handlers}
        page={2}
        bookings={{ ...bookingList, data: [] }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to first page" }));
    expect(handlers.setPage).toHaveBeenCalledWith(1);
    expect(screen.getByText("Showing 0–0 of 1 bookings")).toBeVisible();
  });
});
