"use client";
import {
  Ambulance as AmbulanceIcon,
  ArrowRight,
  Check,
  Hospital,
  Loader2,
  MapPin,
  Route,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { nextStatus, statusLabels } from "@/lib/domain/status";
import type { Booking, BookingStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export const statusStyles: Record<BookingStatus, string> = {
  requested: "bg-amber-50 text-amber-800 border-amber-200",
  assigned: "bg-violet-50 text-violet-700 border-violet-200",
  en_route: "bg-blue-50 text-blue-700 border-blue-200",
  at_pickup: "bg-orange-50 text-orange-700 border-orange-200",
  to_hospital: "bg-teal-50 text-teal-700 border-teal-200",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  cancelled: "bg-stone-100 text-stone-600 border-stone-200",
};
const actions: Partial<Record<BookingStatus, string>> = {
  assigned: "Start response",
  en_route: "Arrived at pickup",
  at_pickup: "Depart for hospital",
  to_hospital: "Complete trip",
};
export function shortId(id: string): string {
  return `RD-${id.slice(0, 6).toUpperCase()}`;
}
export function BookingCard({
  booking,
  pending,
  onAction,
  onDetails,
}: {
  booking: Booking;
  pending: boolean;
  onAction: (id: string, status?: BookingStatus) => void;
  onDetails: (booking: Booking) => void;
}) {
  const next = nextStatus[booking.status];
  const critical = booking.priority === "critical";
  return (
    <article
      data-testid="booking-card"
      className={cn(
        "group flex min-w-0 flex-col rounded-xl border bg-white shadow-xs transition-shadow hover:shadow-md",
        critical ? "border-red-200" : "border-stone-200",
      )}
    >
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
        <button
          onClick={() => onDetails(booking)}
          className="font-mono text-[11px] font-medium tracking-wide text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline"
          aria-label={`View booking for ${booking.patientName}`}
        >
          {shortId(booking.id)}
        </button>
        <Badge
          variant="outline"
          className={cn(
            "gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
            critical
              ? "border-red-100 bg-red-50 text-red-700"
              : booking.priority === "urgent"
                ? "border-amber-100 bg-amber-50 text-amber-800"
                : "border-stone-200 bg-stone-50 text-stone-600",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              critical
                ? "bg-red-500"
                : booking.priority === "urgent"
                  ? "bg-amber-500"
                  : "bg-stone-400",
            )}
          />
          {booking.priority}
        </Badge>
      </div>
      <div className="flex-1 px-5 py-4">
        <button
          onClick={() => onDetails(booking)}
          className="text-left text-[17px] font-semibold tracking-tight text-stone-900 hover:text-red-700"
        >
          {booking.patientName}
        </button>
        <div className="relative mt-4 space-y-3 before:absolute before:top-4 before:bottom-4 before:left-[7px] before:border-l before:border-dashed before:border-stone-200">
          <div className="relative flex items-start gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 bg-white text-stone-400" />
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-stone-400">
                Pickup
              </p>
              <p
                className="mt-0.5 truncate text-[13px] text-stone-700"
                title={booking.pickupLabel}
              >
                {booking.pickupLabel ||
                  `${booking.pickup.latitude.toFixed(4)}, ${booking.pickup.longitude.toFixed(4)}`}
              </p>
            </div>
          </div>
          <div className="relative flex items-start gap-3">
            <Hospital className="mt-0.5 size-4 shrink-0 bg-white text-stone-400" />
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-stone-400">
                Destination
              </p>
              <p
                className="mt-0.5 truncate text-[13px] text-stone-700"
                title={booking.destinationHospital}
              >
                {booking.destinationHospital}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-4 flex h-9 items-center gap-2 rounded-md bg-stone-50 px-2.5 text-[11px] text-stone-500">
          <AmbulanceIcon className="size-3.5 shrink-0" />
          {booking.assignedAmbulance ? (
            <>
              <span className="font-medium text-stone-700">
                {booking.assignedAmbulance.vehicleNumber}
              </span>
              <span className="ml-auto rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold">
                {booking.assignedAmbulance.type}
              </span>
            </>
          ) : (
            <span>Awaiting ambulance assignment</span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium",
            statusStyles[booking.status],
          )}
        >
          {booking.status === "completed" ? (
            <Check className="size-3" />
          ) : (
            <span className="size-1 rounded-full bg-current" />
          )}
          {statusLabels[booking.status]}
        </span>
        {next ? (
          <Button
            size="sm"
            variant={booking.status === "requested" ? "default" : "ghost"}
            disabled={pending}
            onClick={() =>
              onAction(
                booking.id,
                booking.status === "requested" ? undefined : next,
              )
            }
            className={cn(
              "h-7 rounded-md px-2.5 text-[11px]",
              booking.status !== "requested" && "text-stone-700",
            )}
          >
            {pending ? (
              <Loader2 className="size-3 animate-spin" />
            ) : booking.status === "requested" ? (
              <Route className="size-3" />
            ) : null}
            {booking.status === "requested"
              ? "Assign nearest"
              : actions[booking.status]}
            {!pending && booking.status !== "requested" && (
              <ArrowRight className="size-3" />
            )}
          </Button>
        ) : (
          <button
            className="text-xs text-stone-500 hover:underline"
            onClick={() => onDetails(booking)}
          >
            View trip
          </button>
        )}
      </div>
    </article>
  );
}
