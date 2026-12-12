import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
import {
  dispatchKeys,
  useDispatchData,
} from "@/components/dispatch/use-dispatch-data";
import {
  useBookingAction,
  useCreateBooking,
} from "@/components/dispatch/use-booking-mutations";
import { useDispatchRealtime } from "@/components/dispatch/use-dispatch-realtime";
import { Dashboard } from "@/components/dispatch/dashboard";
import { createQueryContext } from "./query-context";
import { booking, bookingList } from "./fixtures";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: vi.fn(),
}));
vi.mock("@/components/dispatch/use-dispatch-realtime", () => ({
  useDispatchRealtime: vi.fn(() => "connected"),
}));
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function mockReads() {
  vi.mocked(api).mockImplementation(async (path) => {
    if (path.startsWith("/bookings?")) return bookingList;
    if (path === "/ambulances") return { data: [] };
    if (path === "/summary")
      return {
        criticalActive: 1,
        availableAmbulances: 0,
        counts: { requested: 1 },
      };
    return booking;
  });
}
beforeEach(() => {
  vi.mocked(api).mockReset();
});

describe("dispatch queries", () => {
  it("exposes initial loading and keeps selected-trip reads disabled until selection", async () => {
    mockReads();
    const { result } = renderHook(
      () => useDispatchData("status=active", null),
      createQueryContext(),
    );
    expect(result.current.isPending).toBe(true);
    expect(result.current.bookings).toBeNull();
    expect(result.current.ambulances).toBeUndefined();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.bookings).toEqual(bookingList);
    expect(result.current.lastSync).toBeInstanceOf(Date);
    expect(api).toHaveBeenCalledTimes(3);
    expect(
      vi
        .mocked(api)
        .mock.calls.every(
          ([, options]) => options?.signal instanceof AbortSignal,
        ),
    ).toBe(true);
  });
  it("reports failures and recovers through explicit retry", async () => {
    vi.mocked(api).mockRejectedValue(new ApiError("Dispatch unavailable"));
    const { result } = renderHook(
      () => useDispatchData("status=active", null),
      createQueryContext(),
    );
    await waitFor(() =>
      expect(result.current.error).toBe("Dispatch unavailable"),
    );
    expect(result.current.isPending).toBe(false);
    expect(result.current.bookings).toBeNull();
    mockReads();
    await act(() => result.current.refresh());
    await waitFor(() => expect(result.current.error).toBe(""));
    expect(result.current.bookings).toEqual(bookingList);
  });
  it("retains cached bookings during a failed background refresh", async () => {
    mockReads();
    const { result } = renderHook(
      () => useDispatchData("status=active", null),
      createQueryContext(),
    );
    await waitFor(() => expect(result.current.bookings).toEqual(bookingList));
    const read = deferred<typeof bookingList>();
    vi.mocked(api).mockImplementation((path) =>
      path.startsWith("/bookings?")
        ? read.promise
        : Promise.resolve({ data: [] }),
    );
    let refresh!: Promise<void>;
    act(() => {
      refresh = result.current.refresh();
    });
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    expect(result.current.bookings).toEqual(bookingList);
    await act(async () => {
      read.reject(new ApiError("Refresh failed"));
      await refresh;
    });
    expect(result.current.bookings).toEqual(bookingList);
    await waitFor(() => expect(result.current.error).toBe("Refresh failed"));
  });
  it("invalidates cached filter variants after socket events and refreshes the selected trip", async () => {
    mockReads();
    const context = createQueryContext();
    context.client.setQueryData(
      dispatchKeys.bookings("status=completed"),
      bookingList,
    );
    const { result } = renderHook(
      () => useDispatchData("status=active", booking.id),
      context,
    );
    await waitFor(() => expect(result.current.selected).toEqual(booking));
    vi.mocked(api).mockClear();
    const refresh = vi.mocked(useDispatchRealtime).mock.calls.at(-1)![0];
    await act(() => refresh());
    expect(api).toHaveBeenCalledWith(
      `/bookings/${booking.id}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(
      context.client.getQueryState(dispatchKeys.bookings("status=completed"))
        ?.isInvalidated,
    ).toBe(true);
  });
});

describe("booking mutations", () => {
  it("tracks concurrent pending bookings and caches successful responses", async () => {
    const first = deferred<typeof booking>();
    const second = deferred<typeof booking>();
    vi.mocked(api).mockImplementation((path) =>
      path.includes(booking.id) ? first.promise : second.promise,
    );
    const context = createQueryContext();
    const { result } = renderHook(useBookingAction, context);
    let a!: Promise<typeof booking>;
    let b!: Promise<typeof booking>;
    act(() => {
      a = result.current.mutateAsync({ id: booking.id });
      b = result.current.mutateAsync({ id: "another-booking" });
    });
    await waitFor(() =>
      expect(result.current.pendingIds).toEqual(
        new Set([booking.id, "another-booking"]),
      ),
    );
    await act(async () => {
      first.resolve({ ...booking, status: "assigned" });
      await a;
    });
    await waitFor(() =>
      expect(result.current.pendingIds).toEqual(new Set(["another-booking"])),
    );
    expect(
      context.client.getQueryData(dispatchKeys.booking(booking.id)),
    ).toMatchObject({ status: "assigned" });
    await act(async () => {
      second.resolve({ ...booking, id: "another-booking", status: "assigned" });
      await b;
    });
    await waitFor(() => expect(result.current.pendingIds.size).toBe(0));
  });
  it("surfaces action failures without retrying writes, and invalidates stale availability", async () => {
    vi.mocked(api).mockRejectedValue(new ApiError("No ambulance available"));
    const context = createQueryContext();
    context.client.setQueryData(dispatchKeys.fleet, { data: [] });
    const { result } = renderHook(useBookingAction, context);
    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: booking.id }),
      ).rejects.toThrow("No ambulance available");
    });
    await waitFor(() =>
      expect(result.current.error?.message).toBe("No ambulance available"),
    );
    expect(api).toHaveBeenCalledTimes(1);
    expect(result.current.pendingIds.size).toBe(0);
    expect(
      context.client.getQueryState(dispatchKeys.fleet)?.isInvalidated,
    ).toBe(true);
  });
  it("caches new bookings and invalidates the queue and summary", async () => {
    vi.mocked(api).mockResolvedValue(booking);
    const context = createQueryContext();
    context.client.setQueryData(
      dispatchKeys.bookings("status=active"),
      bookingList,
    );
    const { result } = renderHook(useCreateBooking, context);
    await act(() =>
      result.current.mutateAsync({
        patientName: booking.patientName,
        phone: booking.phone,
        pickup: booking.pickup,
        pickupLabel: booking.pickupLabel,
        destinationHospital: booking.destinationHospital,
        priority: booking.priority,
      }),
    );
    expect(
      context.client.getQueryData(dispatchKeys.booking(booking.id)),
    ).toEqual(booking);
    expect(
      context.client.getQueryState(dispatchKeys.bookings("status=active"))
        ?.isInvalidated,
    ).toBe(true);
    expect(api).toHaveBeenCalledWith(
      "/bookings",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

it("replaces the initial loading skeleton with an error and retries from the dashboard", async () => {
  vi.mocked(api).mockRejectedValue(new ApiError("Dispatch unavailable"));
  render(<Dashboard />, createQueryContext());
  expect(
    screen.getByRole("status", { name: "Loading bookings" }),
  ).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Dispatch unavailable",
  );
  expect(
    screen.queryByRole("status", { name: "Loading bookings" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      "Bookings could not be loaded. Use Retry above to try again.",
    ),
  ).toBeVisible();
  mockReads();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(
    await screen.findByRole("button", {
      name: "View booking for Frontend Demo",
    }),
  ).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
