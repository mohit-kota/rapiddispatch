"use client";
import { useState } from "react";
import {
  Activity,
  Ambulance,
  CheckCheck,
  CircleAlert,
  Clock3,
  Radio,
  Siren,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { statusLabels } from "@/lib/domain/status";
import type { Booking, BookingStatus } from "@/lib/domain/types";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { BookingBoard } from "./booking-board";
import { BookingDetails } from "./booking-details";
import { BookingForm } from "./booking-form";
import { FleetPanel } from "./fleet-panel";
import { WorkspaceShell, type DispatchView } from "./workspace-shell";
import { useDispatchData } from "./use-dispatch-data";
export function Dashboard() {
  const [view, setView] = useState<DispatchView>("dispatch");
  const [status, setStatus] = useState("active");
  const [priority, setPriority] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState("");
  const query = new URLSearchParams({
    status,
    page: String(page),
    pageSize: "6",
    ...(priority !== "all" && { priority }),
  }).toString();
  const data = useDispatchData(query, selectedId);
  const activeCount = data.summary
    ? Object.entries(data.summary.counts)
        .filter(([key]) => !["completed", "cancelled"].includes(key))
        .reduce((sum, [, count]) => sum + count, 0)
    : null;
  function changeView(next: DispatchView) {
    setView(next);
    setStatus(next === "history" ? "completed" : "active");
    setPriority("all");
    setPage(1);
    setActionError("");
  }
  async function act(id: string, next?: BookingStatus) {
    setPending((current) => new Set(current).add(id));
    setActionError("");
    try {
      await api<Booking>(`/bookings/${id}/${next ? "status" : "assign"}`, {
        method: next ? "PATCH" : "POST",
        ...(next && { body: JSON.stringify({ status: next }) }),
      });
      toast.success(
        next
          ? `Booking ${statusLabels[next].toLowerCase()}.`
          : "Nearest ambulance assigned.",
      );
      await data.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not update booking.";
      setActionError(message);
      toast.error(message);
      await data.refresh();
    } finally {
      setPending((current) => {
        const updated = new Set(current);
        updated.delete(id);
        return updated;
      });
    }
  }
  const metrics = [
    {
      label: "Active bookings",
      value: activeCount,
      icon: Activity,
      color: "text-blue-600 bg-blue-50",
      detail: "Across all trip stages",
    },
    {
      label: "Critical cases",
      value: data.summary?.criticalActive,
      icon: Siren,
      color: "text-red-600 bg-red-50",
      detail: "Prioritized for ALS response",
    },
    {
      label: "Available ambulances",
      value: data.summary?.availableAmbulances,
      icon: Ambulance,
      color: "text-emerald-600 bg-emerald-50",
      detail: `${data.summary?.totalAmbulances ?? "—"} vehicles in Hyderabad`,
    },
    {
      label: "Completed trips",
      value: data.summary?.counts.completed,
      icon: CheckCheck,
      color: "text-violet-600 bg-violet-50",
      detail: "Safely at destination",
    },
  ];
  return (
    <>
      <WorkspaceShell
        view={view}
        onViewChange={changeView}
        activeCount={activeCount}
        connectionError={data.error}
        connection={data.connection}
        lastSync={data.lastSync}
      >
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.15em] text-stone-400">
              <span className="h-px w-5 bg-red-500" />
              Emergency response operations
            </div>
            <h1 className="text-[27px] font-semibold tracking-[-1px] sm:text-[30px]">
              {view === "dispatch"
                ? "Dispatch overview"
                : view === "fleet"
                  ? "Your ambulance fleet"
                  : "Trip history"}
            </h1>
            <p className="mt-1.5 text-xs text-stone-500">
              {view === "dispatch"
                ? "Every second counts. Keep your city moving toward care."
                : view === "fleet"
                  ? "A live view of vehicle availability across Hyderabad."
                  : "Review completed and cancelled bookings."}
            </p>
          </div>
          <BookingForm
            onCreated={() => {
              toast.success("Booking created. Ready for assignment.");
              if (
                view !== "dispatch" ||
                status !== "active" ||
                page !== 1 ||
                priority !== "all"
              )
                changeView("dispatch");
              else void data.refresh();
            }}
          />
        </div>

        {(data.error || actionError) && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <CircleAlert className="size-4 shrink-0" />
            <span className="flex-1">
              {actionError ||
                `${data.error} Displayed data may be out of date.`}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setActionError("");
                void data.refresh();
              }}
            >
              Retry
            </Button>
          </div>
        )}
        <div className="mb-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-stone-200 bg-white px-4 py-4 sm:px-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-stone-500">
                  {metric.label}
                </p>
                <div
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg",
                    metric.color,
                  )}
                >
                  <metric.icon className="size-4" />
                </div>
              </div>
              <div className="mt-2 text-[30px] leading-none font-semibold tracking-tight">
                {metric.value === undefined || metric.value === null ? (
                  <Skeleton className="h-8 w-10" />
                ) : (
                  metric.value.toString().padStart(2, "0")
                )}
              </div>
              <p className="mt-2.5 text-[10px] text-stone-400">
                {metric.detail}
              </p>
            </div>
          ))}
        </div>
        {view === "fleet" ? (
          <FleetPanel ambulances={data.ambulances} expanded />
        ) : (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_272px]">
            <BookingBoard
              view={view}
              bookings={data.bookings}
              status={status}
              priority={priority}
              page={page}
              pending={pending}
              setStatus={setStatus}
              setPriority={setPriority}
              setPage={setPage}
              onAction={(id, next) => {
                void act(id, next);
              }}
              onDetails={(booking) => setSelectedId(booking.id)}
              onRefresh={() => {
                void data.refresh();
              }}
            />
            <aside className="space-y-4">
              <FleetPanel
                ambulances={data.ambulances}
                onExpand={() => changeView("fleet")}
              />
              <section className="rounded-xl border border-stone-200 bg-white p-5">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Clock3 className="size-4 text-stone-400" />
                  Response time
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight">
                  {data.summary?.averagePickupMinutes != null
                    ? data.summary.averagePickupMinutes.toFixed(1)
                    : "—"}
                  <span className="ml-1 text-xs font-normal text-stone-400">
                    min
                  </span>
                </p>
                <p className="mt-1.5 text-[10px] leading-relaxed text-stone-400">
                  Average from request to patient pickup, across trips that
                  reached pickup.
                </p>
              </section>
              <div className="flex gap-2 px-1 text-[10px] leading-relaxed text-stone-400">
                <Radio className="mt-0.5 size-3 shrink-0" />
                <p>
                  Live updates via WebSocket.
                  <br />
                  {data.lastSync
                    ? `Last synced ${data.lastSync.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" })} IST`
                    : "Waiting for first sync…"}
                </p>
              </div>
            </aside>
          </div>
        )}
      </WorkspaceShell>
      <BookingDetails
        booking={selectedId ? data.selected : null}
        pending={selectedId ? pending.has(selectedId) : false}
        onClose={() => setSelectedId(null)}
        onCancel={async (id) => {
          await act(id, "cancelled");
        }}
      />
    </>
  );
}
