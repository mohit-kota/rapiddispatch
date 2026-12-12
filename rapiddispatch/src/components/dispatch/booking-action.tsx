"use client";
import { Ambulance, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { nextStatus } from "@/lib/domain/status";
import type { Booking, BookingStatus } from "@/lib/domain/types";

const actionLabels: Partial<Record<BookingStatus, string>> = {
  requested: "Assign nearest",
  assigned: "Start response",
  en_route: "Arrived at pickup",
  at_pickup: "Depart for hospital",
  to_hospital: "Complete trip",
};
export function BookingAction({
  booking,
  pending,
  disabled = false,
  onAction,
}: {
  booking: Booking;
  pending: boolean;
  disabled?: boolean;
  onAction: (id: string, status?: BookingStatus) => void;
}) {
  const next = nextStatus[booking.status];
  if (!next) return null;
  return (
    <Button
      className="h-12 w-full rounded-lg text-base font-semibold shadow-none"
      disabled={pending || disabled}
      onClick={() =>
        onAction(booking.id, booking.status === "requested" ? undefined : next)
      }
    >
      {pending ? (
        <Loader2 className="size-5 animate-spin" />
      ) : booking.status === "requested" ? (
        <Ambulance className="size-5" />
      ) : (
        <ArrowRight className="size-5" />
      )}
      {actionLabels[booking.status]}
    </Button>
  );
}
