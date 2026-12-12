"use client";
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDispatchRealtime } from "./use-dispatch-realtime";
import { api } from "@/lib/api";
import type {
  Ambulance,
  Booking,
  BookingList,
  DispatchSummary,
} from "@/lib/domain/types";

export const dispatchKeys = {
  all: ["dispatch"] as const,
  bookings: (filters: string) => ["dispatch", "bookings", filters] as const,
  fleet: ["dispatch", "fleet"] as const,
  summary: ["dispatch", "summary"] as const,
  booking: (id: string | null) => ["dispatch", "booking", id] as const,
};

export function useDispatchData(filters: string, selectedId: string | null) {
  const client = useQueryClient();
  const bookings = useQuery({
    queryKey: dispatchKeys.bookings(filters),
    queryFn: ({ signal }) =>
      api<BookingList>(`/bookings?${filters}`, { signal }),
  });
  const fleet = useQuery({
    queryKey: dispatchKeys.fleet,
    queryFn: ({ signal }) =>
      api<{ data: Ambulance[] }>("/ambulances", { signal }),
  });
  const summary = useQuery({
    queryKey: dispatchKeys.summary,
    queryFn: ({ signal }) => api<DispatchSummary>("/summary", { signal }),
  });
  const selected = useQuery({
    queryKey: dispatchKeys.booking(selectedId),
    queryFn: ({ signal }) =>
      api<Booking>(`/bookings/${selectedId}`, { signal }),
    enabled: selectedId !== null,
  });
  const refresh = useCallback(
    () => client.invalidateQueries({ queryKey: dispatchKeys.all }),
    [client],
  );
  const connection = useDispatchRealtime(refresh);
  const error =
    bookings.error ?? fleet.error ?? summary.error ?? selected.error;
  const updatedAt = Math.max(
    bookings.dataUpdatedAt,
    fleet.dataUpdatedAt,
    summary.dataUpdatedAt,
    selected.dataUpdatedAt,
  );
  return {
    connection,
    bookings: bookings.data ?? null,
    ambulances: fleet.data?.data,
    summary: summary.data ?? null,
    selected: selected.data ?? null,
    lastSync: updatedAt ? new Date(updatedAt) : null,
    isPending: bookings.isPending,
    fleetError: fleet.error?.message ?? "",
    isFetching: bookings.isFetching || fleet.isFetching || summary.isFetching,
    error: error?.message ?? "",
    refresh,
  };
}
