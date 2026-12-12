"use client";
import { useState } from "react";
import { Ambulance, Check, Hospital, MapPin, Phone, X } from "lucide-react";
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
import { canCancel, statusLabels } from "@/lib/domain/status";
import type { Booking } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { shortId, statusStyles } from "./booking-card";

export function BookingDetails({
  booking,
  pending,
  onClose,
  onCancel,
}: {
  booking: Booking | null;
  pending: boolean;
  onClose: () => void;
  onCancel: (id: string) => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Sheet
        open={!!booking}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-[460px]">
          <SheetHeader className="border-b px-6 py-6">
            <SheetDescription className="font-mono text-xs">
              {booking && shortId(booking.id)}
            </SheetDescription>
            <SheetTitle className="text-xl">{booking?.patientName}</SheetTitle>
          </SheetHeader>
          {booking && (
            <div className="space-y-7 p-6">
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium",
                    statusStyles[booking.status],
                  )}
                >
                  {statusLabels[booking.status]}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {booking.priority} priority
                </span>
              </div>
              <div className="space-y-4 text-sm">
                <div className="flex gap-3">
                  <Phone className="mt-0.5 size-4 text-stone-400" />
                  <div>
                    <p className="text-xs text-stone-500">Phone</p>
                    <p className="mt-1">{booking.phone}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <MapPin className="mt-0.5 size-4 text-stone-400" />
                  <div>
                    <p className="text-xs text-stone-500">Pickup</p>
                    <p className="mt-1">
                      {booking.pickupLabel || "Custom location"}
                    </p>
                    <p className="mt-1 font-mono text-xs text-stone-500">
                      {booking.pickup.latitude.toFixed(5)},{" "}
                      {booking.pickup.longitude.toFixed(5)}
                    </p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Hospital className="mt-0.5 size-4 text-stone-400" />
                  <div>
                    <p className="text-xs text-stone-500">
                      Destination hospital
                    </p>
                    <p className="mt-1">{booking.destinationHospital}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Ambulance className="mt-0.5 size-4 text-stone-400" />
                  <div>
                    <p className="text-xs text-stone-500">Assigned ambulance</p>
                    <p className="mt-1">
                      {booking.assignedAmbulance
                        ? `${booking.assignedAmbulance.vehicleNumber} · ${booking.assignedAmbulance.type}`
                        : "Not assigned yet"}
                    </p>
                    {booking.distanceKm !== null && (
                      <p className="mt-1 text-xs text-stone-500">
                        {booking.distanceKm.toFixed(2)} km from pickup when
                        assigned
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {booking.etaMinutes !== null && (
                <div className="rounded-lg border bg-stone-50 p-3 text-xs text-stone-600">
                  <p className="font-medium">
                    Estimated arrival at assignment: {booking.etaMinutes} min
                  </p>
                  <p className="mt-1 text-stone-500">
                    Demo estimate at 25 km/h. Actual traffic and road conditions
                    are not included.
                  </p>
                </div>
              )}
              <div className="border-t pt-5">
                <h3 className="text-sm font-semibold">Trip timeline</h3>
                <ol className="mt-5 space-y-0">
                  {booking.history.map((change, index) => (
                    <li
                      key={change.status}
                      className="relative flex gap-3 pb-6 last:pb-0"
                    >
                      <span
                        className="absolute top-5 bottom-0 left-[9px] border-l border-stone-200 last:hidden"
                        aria-hidden
                      />
                      <span
                        className={cn(
                          "relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full",
                          index === booking.history.length - 1
                            ? "bg-red-600 text-white"
                            : "bg-stone-100 text-stone-500",
                        )}
                      >
                        {change.status === "cancelled" ? (
                          <X className="size-3" />
                        ) : (
                          <Check className="size-3" />
                        )}
                      </span>
                      <div>
                        <p className="text-sm font-medium">
                          {statusLabels[change.status]}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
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
              {canCancel(booking.status) && (
                <div className="border-t pt-5">
                  <Button
                    variant="outline"
                    className="w-full text-red-700 hover:bg-red-50 hover:text-red-800"
                    disabled={pending}
                    onClick={() => setConfirm(true)}
                  >
                    Cancel booking
                  </Button>
                  <p className="mt-2 text-center text-[11px] text-stone-400">
                    The assigned ambulance will become available again.
                  </p>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this booking?</DialogTitle>
            <DialogDescription>
              This ends the booking for {booking?.patientName} and releases the
              assigned ambulance.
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
                if (booking) await onCancel(booking.id);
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
