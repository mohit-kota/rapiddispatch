"use client";
import { Hospital, Loader2, MapPin } from "lucide-react";
import type { Booking } from "@/lib/domain/types";
import { PriorityBadge, shortId, StatusBadge } from "./booking-presentation";

export function BookingRow({
  booking,
  selected,
  pending,
  onDetails,
}: {
  booking: Booking;
  selected: boolean;
  pending: boolean;
  onDetails: (booking: Booking) => void;
}) {
  return (
    <li data-testid="booking-row">
      <button
        type="button"
        className="booking-row"
        aria-label={`View booking for ${booking.patientName}`}
        aria-pressed={selected}
        aria-busy={pending}
        onClick={() => onDetails(booking)}
      >
        <span className="booking-patient min-w-0">
          <span className="block break-words text-[18px] font-semibold leading-snug text-stone-950">
            {booking.patientName}
          </span>
          <span className="mt-1 block font-mono text-[13px] text-stone-600">
            {shortId(booking.id)}
          </span>
        </span>
        <span className="booking-route min-w-0 space-y-1.5 text-sm leading-snug">
          <span className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-stone-500" />
            <span>
              {booking.pickupLabel ||
                `${booking.pickup.latitude.toFixed(4)}, ${booking.pickup.longitude.toFixed(4)}`}
            </span>
          </span>
          <span className="flex items-start gap-2">
            <Hospital className="mt-0.5 size-3.5 shrink-0 text-stone-500" />
            <span>{booking.destinationHospital}</span>
          </span>
        </span>
        <span className="booking-priority">
          <PriorityBadge priority={booking.priority} />
        </span>
        <span className="booking-status">
          <StatusBadge status={booking.status} />
        </span>
        <span className="booking-vehicle min-w-0 text-sm leading-snug">
          {booking.assignedAmbulance ? (
            <>
              <span className="block">
                {booking.assignedAmbulance.vehicleNumber}
              </span>
              <span className="mt-1 inline-block rounded border border-stone-200 bg-white px-1.5 py-0.5 text-xs text-stone-700">
                {booking.assignedAmbulance.type}
              </span>
            </>
          ) : (
            <span className="text-stone-600">Unassigned</span>
          )}
          {pending && (
            <Loader2
              className="mt-1 size-3.5 animate-spin"
              aria-label="Updating booking"
            />
          )}
        </span>
      </button>
    </li>
  );
}
