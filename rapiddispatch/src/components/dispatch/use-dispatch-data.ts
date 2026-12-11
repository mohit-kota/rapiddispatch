"use client";
import useSWR from "swr";
import { api } from "@/lib/api";
import type {
  Ambulance,
  Booking,
  BookingList,
  DispatchSummary,
} from "@/lib/domain/types";

export function useDispatchData(query: string, selectedId: string | null) {
  const { data, error, mutate } = useSWR(
    ["dispatch", query, selectedId] as const,
    async ([, filters, id]) => {
      const [bookings, fleet, summary, selected] = await Promise.all([
        api<BookingList>(`/bookings?${filters}`),
        api<{ data: Ambulance[] }>("/ambulances"),
        api<DispatchSummary>("/summary"),
        id ? api<Booking>(`/bookings/${id}`) : Promise.resolve(null),
      ]);
      return {
        bookings,
        ambulances: fleet.data,
        summary,
        selected,
        lastSync: new Date(),
      };
    },
    { refreshInterval: 5000, keepPreviousData: true },
  );
  return {
    bookings: data?.bookings ?? null,
    ambulances: data?.ambulances ?? [],
    summary: data?.summary ?? null,
    selected: data?.selected?.id === selectedId ? data.selected : null,
    lastSync: data?.lastSync ?? null,
    error: error instanceof Error ? error.message : "",
    refresh: async () => {
      await mutate().catch(() => undefined);
    },
  };
}
