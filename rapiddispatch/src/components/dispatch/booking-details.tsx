"use client";
import { useState, useSyncExternalStore } from "react";
import {
  Ambulance as AmbulanceIcon,
  Check,
  Hospital,
  Info,
  MapPin,
  Phone,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { canCancel, nextStatus, statusLabels } from "@/lib/domain/status";
import type { Ambulance, Booking, BookingStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { BookingAction } from "./booking-action";
import { PriorityBadge, shortId, StatusBadge } from "./booking-presentation";

const desktopQuery = "(min-width: 1280px)";
function subscribeToDesktop(callback: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const isDesktop = () => window.matchMedia(desktopQuery).matches;
const serverDesktop = () => true;

function TripContent({
  booking,
  pending,
  ambulances,
  onAction,
  onRequestCancel,
}: {
  booking: Booking;
  pending: boolean;
  ambulances?: Ambulance[];
  onAction: (id: string, status?: BookingStatus) => void;
  onRequestCancel: () => void;
}) {
  const available = ambulances?.filter((item) => item.status === "available");
  const als = available?.filter((item) => item.type === "ALS").length ?? 0;
  const requested = booking.status === "requested";
  return (
    <div className="trip-panel-content" data-testid="trip-details">
      <p className="font-mono text-[13px] text-stone-600">
        {shortId(booking.id)}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="break-words text-2xl font-semibold leading-tight tracking-tight">
          {booking.patientName}
        </h2>
        <div className="flex gap-2">
          <PriorityBadge priority={booking.priority} />
          <StatusBadge status={booking.status} />
        </div>
      </div>
      <div className="mt-6 flex items-center gap-3 text-[15px]">
        <Phone className="size-4 shrink-0 text-stone-500" />
        <span className="sr-only">Phone</span>
        <a
          className="font-medium underline-offset-4 hover:underline"
          href={`tel:${booking.phone}`}
        >
          {booking.phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}
        </a>
      </div>
      <div className="trip-section space-y-6">
        <div className="flex items-start gap-3">
          <MapPin className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div className="min-w-0">
            <p className="text-sm text-stone-600">Pickup</p>
            <p className="mt-1 break-words text-[17px] font-semibold">
              {booking.pickupLabel || "Custom location"}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Hospital className="mt-0.5 size-5 shrink-0 text-stone-500" />
          <div className="min-w-0">
            <p className="text-sm text-stone-600">Hospital</p>
            <p className="mt-1 break-words text-[17px] font-semibold">
              {booking.destinationHospital}
            </p>
          </div>
        </div>
      </div>
      {booking.assignedAmbulance && (
        <div className="trip-section">
          <div className="flex items-start gap-3">
            <AmbulanceIcon className="mt-0.5 size-5 shrink-0 text-stone-500" />
            <div>
              <p className="text-sm text-stone-600">Assigned ambulance</p>
              <p className="mt-1 text-[17px] font-semibold">
                {booking.assignedAmbulance.vehicleNumber}{" "}
                <span className="ml-1 text-xs font-medium text-stone-600">
                  {booking.assignedAmbulance.type}
                </span>
              </p>
              {booking.distanceKm !== null && (
                <p className="mt-1 text-[13px] text-stone-600">
                  {booking.distanceKm.toFixed(2)} km from pickup when assigned
                </p>
              )}
            </div>
          </div>
          {booking.etaMinutes !== null && (
            <div className="mt-4 rounded-lg bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
              <p className="font-medium">
                Estimated arrival at assignment: {booking.etaMinutes} min
              </p>
              <p className="mt-1">
                Demo estimate at 25 km/h. Actual traffic and road conditions are
                not included.
              </p>
            </div>
          )}
        </div>
      )}
      <div className="trip-section">
        <h3 className="text-lg font-semibold">Trip timeline</h3>
        <ol className="mt-5 space-y-5">
          {booking.history.map((change, index) => (
            <li key={change.status} className="flex gap-3">
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                  index === booking.history.length - 1
                    ? "bg-red-600 text-white"
                    : "bg-stone-100 text-stone-600",
                )}
              >
                {change.status === "cancelled" ? (
                  <X className="size-3.5" />
                ) : (
                  <Check className="size-3.5" />
                )}
              </span>
              <div>
                <p className="text-[15px] font-semibold">
                  {statusLabels[change.status]}
                </p>
                <p className="mt-1 text-[13px] text-stone-600">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(change.changedAt))}{" "}
                  IST
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {nextStatus[booking.status] && (
        <section className="trip-section" aria-label="Next booking action">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">
              {requested ? "Assign an ambulance" : "Next step"}
            </h3>
            {requested && available && (
              <span className="text-[13px] text-stone-600">
                {als} ALS · {available.length - als} BLS available
              </span>
            )}
          </div>
          {requested && (
            <p className="my-5 flex items-start gap-2 text-sm leading-relaxed text-stone-600">
              <Info className="mt-0.5 size-4 shrink-0" />
              {available?.length === 0
                ? "No ambulance is available. Availability updates automatically."
                : booking.priority === "critical"
                  ? "ALS preferred for critical requests."
                  : "The nearest available ambulance will be assigned."}
            </p>
          )}
          <div className={requested ? "" : "mt-4"}>
            <BookingAction
              booking={booking}
              pending={pending}
              disabled={requested && available?.length === 0}
              onAction={onAction}
            />
          </div>
        </section>
      )}
      {canCancel(booking.status) && (
        <div className="trip-section flex justify-end">
          <Button
            variant="ghost"
            className="h-10 px-0 text-sm text-red-700 hover:bg-transparent hover:text-red-800 hover:underline"
            disabled={pending}
            onClick={onRequestCancel}
          >
            Cancel booking
          </Button>
        </div>
      )}
      <details className="mt-5 text-xs text-stone-500">
        <summary className="cursor-pointer hover:text-stone-800">
          Pickup coordinates
        </summary>
        <p className="mt-2 font-mono">
          {booking.pickup.latitude.toFixed(5)},{" "}
          {booking.pickup.longitude.toFixed(5)}
        </p>
      </details>
    </div>
  );
}
export function BookingDetails({
  booking,
  pending,
  ambulances,
  mobileOpen = false,
  onClose,
  onAction,
  onCancel,
}: {
  booking: Booking | null;
  pending: boolean;
  ambulances?: Ambulance[];
  mobileOpen?: boolean;
  onClose: () => void;
  onAction: (id: string, status?: BookingStatus) => void;
  onCancel: (id: string) => Promise<boolean | void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const desktop = useSyncExternalStore(
    subscribeToDesktop,
    isDesktop,
    serverDesktop,
  );
  const content = booking ? (
    <TripContent
      booking={booking}
      pending={pending}
      ambulances={ambulances}
      onAction={onAction}
      onRequestCancel={() => setConfirm(true)}
    />
  ) : (
    <div className="trip-panel-content flex min-h-[360px] flex-col items-center justify-center text-center">
      <AmbulanceIcon className="mb-4 size-8 text-stone-400" />
      <h2 className="text-lg font-semibold">Trip details</h2>
      <p className="mt-2 max-w-60 text-sm leading-relaxed text-stone-600">
        Select a booking to see its route, timeline and next action.
      </p>
    </div>
  );
  return (
    <>
      <aside className="trip-panel hidden xl:block" aria-label="Trip details">
        {content}
      </aside>
      <Sheet
        open={!desktop && mobileOpen && !!booking}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-[460px] xl:hidden">
          <SheetHeader className="sr-only">
            <SheetTitle>Trip details</SheetTitle>
            <SheetDescription>{booking?.patientName}</SheetDescription>
          </SheetHeader>
          {content}
        </SheetContent>
      </Sheet>
      <Dialog
        open={confirm}
        onOpenChange={(open) => {
          if (!pending) setConfirm(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this booking?</DialogTitle>
            <DialogDescription>
              This ends the booking for {booking?.patientName}.
              {booking?.assignedAmbulance
                ? " The assigned ambulance will become available again."
                : " No ambulance has been assigned."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirm(false)}
              disabled={pending}
            >
              Keep booking
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                if (booking && (await onCancel(booking.id)) !== false)
                  setConfirm(false);
              }}
            >
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
