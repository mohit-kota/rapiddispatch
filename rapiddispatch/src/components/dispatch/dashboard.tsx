"use client";
import { useState } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { statusLabels } from "@/lib/domain/status";
import type { BookingStatus } from "@/lib/domain/types";
import { BookingBoard } from "./booking-board";
import { BookingDetails } from "./booking-details";
import { BookingForm } from "./booking-form";
import { FleetPanel } from "./fleet-panel";
import { WorkspaceShell, type DispatchView } from "./workspace-shell";
import { useDispatchData } from "./use-dispatch-data";
import { useBookingAction } from "./use-booking-mutations";
import "./dispatch.css";

export function Dashboard() {
  const [view, setView] = useState<DispatchView>("dispatch");
  const [status, setStatus] = useState("active");
  const [priority, setPriority] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const action = useBookingAction();
  const pending = action.pendingIds;
  const actionError = action.error?.message ?? "";
  const query = new URLSearchParams({
    status,
    page: String(page),
    pageSize: "6",
    ...(priority !== "all" && { priority }),
  }).toString();
  const data = useDispatchData(query, selectedId);
  const selected = selectedId
    ? (data.selected ??
      data.bookings?.data.find((booking) => booking.id === selectedId) ??
      null)
    : null;
  const activeCount = data.summary
    ? Object.entries(data.summary.counts)
        .filter(([key]) => !["completed", "cancelled"].includes(key))
        .reduce((sum, [, count]) => sum + count, 0)
    : null;
  function resetSelection() {
    setSelectedId(null);
    setDetailsOpen(false);
  }
  function changeView(next: DispatchView) {
    setView(next);
    setStatus(next === "history" ? "completed" : "active");
    setPriority("all");
    setPage(1);
    action.reset();
    resetSelection();
  }
  async function act(id: string, next?: BookingStatus): Promise<boolean> {
    try {
      await action.mutateAsync({ id, next });
      toast.success(
        next
          ? `Booking ${statusLabels[next].toLowerCase()}.`
          : "Nearest ambulance assigned.",
      );
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not update booking.";
      toast.error(message);
      return false;
    }
  }
  return (
    <WorkspaceShell
      view={view}
      onViewChange={changeView}
      connectionError={data.error}
      connection={data.connection}
      lastSync={data.lastSync}
      actions={
        <BookingForm
          onCreated={(booking) => {
            toast.success("Booking created. Ready for assignment.");
            changeView("dispatch");
            setSelectedId(booking.id);
            setDetailsOpen(true);
          }}
        />
      }
    >
      {(data.error || actionError) && (
        <div
          role="alert"
          className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">
            {actionError || `${data.error} Displayed data may be out of date.`}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              action.reset();
              void data.refresh();
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {view === "fleet" ? (
        <FleetPanel ambulances={data.ambulances} error={!!data.fleetError} />
      ) : (
        <div className="dispatch-rails">
          <div className="dispatch-queue">
            <div className="dispatch-summary" aria-label="Dispatch summary">
              {view === "dispatch" ? (
                <>
                  <span className="font-semibold">
                    {activeCount ?? "—"} active
                  </span>
                  <span>{data.summary?.criticalActive ?? "—"} critical</span>
                  <span>
                    {data.summary?.availableAmbulances ?? "—"} ambulances
                    available
                  </span>
                </>
              ) : (
                <>
                  <span className="font-semibold">
                    {data.summary?.counts.completed ?? "—"} completed
                  </span>
                  <span>{data.summary?.counts.cancelled ?? "—"} cancelled</span>
                </>
              )}
            </div>
            <BookingBoard
              view={view}
              bookings={data.bookings}
              loading={data.isPending}
              refreshing={data.isFetching}
              status={status}
              priority={priority}
              page={page}
              pending={pending}
              selectedId={selected?.id ?? null}
              counts={data.summary?.counts}
              setStatus={(value) => {
                setStatus(value);
                resetSelection();
              }}
              setPriority={(value) => {
                setPriority(value);
                resetSelection();
              }}
              setPage={(value) => {
                setPage(value);
                resetSelection();
              }}
              onDetails={(booking) => {
                setSelectedId(booking.id);
                setDetailsOpen(true);
              }}
              onRefresh={() => {
                void data.refresh();
              }}
            />
          </div>
          <BookingDetails
            key={selected?.id ?? "empty"}
            booking={selected}
            pending={selected ? pending.has(selected.id) : false}
            ambulances={data.ambulances}
            open={detailsOpen}
            onClose={() => setDetailsOpen(false)}
            onAction={(id, next) => {
              void act(id, next);
            }}
            onCancel={(id) => act(id, "cancelled")}
          />
        </div>
      )}
    </WorkspaceShell>
  );
}
