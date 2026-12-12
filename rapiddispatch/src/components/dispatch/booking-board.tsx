"use client";
import { CheckCheck, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { statusLabels } from "@/lib/domain/status";
import {
  bookingStatuses,
  type Booking,
  type BookingList,
  type BookingStatus,
  type DispatchSummary,
} from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { BookingRow } from "./booking-row";

type BookingBoardProps = {
  view: "dispatch" | "history";
  bookings: BookingList | null;
  loading?: boolean;
  refreshing?: boolean;
  status: string;
  priority: string;
  page: number;
  pending: Set<string>;
  selectedId: string | null;
  counts?: DispatchSummary["counts"];
  setStatus: (status: string) => void;
  setPriority: (priority: string) => void;
  setPage: (page: number) => void;
  onDetails: (booking: Booking) => void;
  onRefresh: () => void;
};
export function BookingBoard({
  view,
  bookings,
  loading = bookings === null,
  refreshing = false,
  status,
  priority,
  page,
  pending,
  selectedId,
  counts,
  setStatus,
  setPriority,
  setPage,
  onDetails,
  onRefresh,
}: BookingBoardProps) {
  const activeCount = counts
    ? Object.entries(counts)
        .filter(([key]) => !["completed", "cancelled"].includes(key))
        .reduce((sum, [, count]) => sum + count, 0)
    : undefined;
  return (
    <section className="min-w-0" aria-label="Booking board">
      <h2
        className={
          view === "history" ? "mb-3 text-lg font-semibold" : "sr-only"
        }
      >
        {view === "history" ? "Past bookings" : "Booking board"}
      </h2>
      <div className="dispatch-filters">
        <div
          className="dispatch-tabs"
          role="group"
          aria-label="Filter by booking status"
        >
          {(view === "history"
            ? ["completed", "cancelled"]
            : [
                "active",
                ...bookingStatuses.filter(
                  (item) => !["completed", "cancelled"].includes(item),
                ),
              ]
          ).map((item) => {
            const count =
              item === "active" ? activeCount : counts?.[item as BookingStatus];
            return (
              <button
                key={item}
                onClick={() => {
                  setStatus(item);
                  setPage(1);
                }}
                aria-pressed={status === item}
                className={cn(
                  "min-h-12 shrink-0 whitespace-nowrap border-b-2 px-2 py-3 text-[13px] font-medium transition-colors first:pl-0",
                  status === item
                    ? "border-red-600 text-red-700"
                    : "border-transparent text-stone-600 hover:text-stone-950",
                )}
              >
                {item === "active"
                  ? "All active"
                  : statusLabels[item as BookingStatus]}
                {priority === "all" && count !== undefined && (
                  <span aria-hidden> ({count})</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5 py-1">
          <Select
            value={priority}
            onValueChange={(value) => {
              setPriority(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by priority"
              className="h-9! w-[128px] rounded-lg bg-white text-[13px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
              <SelectItem value="normal">Normal</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh bookings"
            disabled={refreshing}
            onClick={onRefresh}
            className="text-stone-500"
          >
            <RefreshCw className={cn("size-4", refreshing && "animate-spin")} />
          </Button>
        </div>
      </div>
      <div className="dispatch-table-head" aria-hidden>
        <span>Patient / Trip ID</span>
        <span>Route (Pickup → Destination)</span>
        <span>Priority</span>
        <span>Status</span>
        <span>Ambulance</span>
      </div>
      {!bookings && !loading ? (
        <p className="py-12 text-center text-sm text-stone-600">
          Bookings could not be loaded. Use Retry above to try again.
        </p>
      ) : !bookings ? (
        <div
          className="space-y-1 py-4"
          role="status"
          aria-label="Loading bookings"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-[88px] rounded" />
          ))}
        </div>
      ) : bookings.data.length === 0 ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center px-6 text-center">
          <CheckCheck className="mb-4 size-8 text-stone-400" />
          <h3 className="text-base font-semibold">
            {view === "history"
              ? "No trips to show yet"
              : "All clear in this view"}
          </h3>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-stone-600">
            {view === "history"
              ? "Completed or cancelled bookings will appear here."
              : "No bookings match these filters. Create a booking or choose another status."}
          </p>
          {page > 1 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setPage(1)}
            >
              Back to first page
            </Button>
          )}
        </div>
      ) : (
        <ul className="booking-list" aria-label="Bookings">
          {bookings.data.map((booking) => (
            <BookingRow
              key={booking.id}
              booking={booking}
              selected={selectedId === booking.id}
              pending={pending.has(booking.id)}
              onDetails={onDetails}
            />
          ))}
        </ul>
      )}
      {bookings && bookings.pagination.total > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <span>
            Showing{" "}
            {bookings.data.length
              ? (page - 1) * bookings.pagination.pageSize + 1
              : 0}
            –
            {bookings.data.length
              ? Math.min(
                  page * bookings.pagination.pageSize,
                  bookings.pagination.total,
                )
              : 0}{" "}
            of {bookings.pagination.total} bookings
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span>
              {page} / {Math.max(1, bookings.pagination.totalPages)}
            </span>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Next page"
              disabled={page >= bookings.pagination.totalPages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
