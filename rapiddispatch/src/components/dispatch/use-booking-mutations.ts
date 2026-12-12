"use client";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Booking, BookingStatus } from "@/lib/domain/types";
import type { CreateBookingInput } from "@/lib/domain/validation";
import { dispatchKeys } from "./use-dispatch-data";

export function useCreateBooking() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBookingInput) =>
      api<Booking>("/bookings", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: (booking) => {
      client.setQueryData(dispatchKeys.booking(booking.id), booking);
    },
    onSettled: () => client.invalidateQueries({ queryKey: dispatchKeys.all }),
  });
}

type BookingAction = { id: string; next?: BookingStatus };
const actionKey = ["booking-action"] as const;

export function useBookingAction() {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey: actionKey,
    mutationFn: ({ id, next }: BookingAction) =>
      api<Booking>(`/bookings/${id}/${next ? "status" : "assign"}`, {
        method: next ? "PATCH" : "POST",
        ...(next && { body: JSON.stringify({ status: next }) }),
      }),
    onSuccess: (booking) => {
      client.setQueryData(dispatchKeys.booking(booking.id), booking);
    },
    onSettled: () => client.invalidateQueries({ queryKey: dispatchKeys.all }),
  });
  const pendingIds = useMutationState({
    filters: { mutationKey: actionKey, status: "pending" },
    select: (entry) => (entry.state.variables as BookingAction).id,
  });
  return { ...mutation, pendingIds: new Set(pendingIds) };
}
