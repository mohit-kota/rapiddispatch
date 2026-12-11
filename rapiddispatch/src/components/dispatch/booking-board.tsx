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
} from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { BookingCard } from "./booking-card";

type BookingBoardProps = {
  view: "dispatch" | "history";
  bookings: BookingList | null;
  status: string;
  priority: string;
  page: number;
  pending: Set<string>;
  setStatus: (status: string) => void;
  setPriority: (priority: string) => void;
  setPage: (page: number) => void;
  onAction: (id: string, status?: BookingStatus) => void;
  onDetails: (booking: Booking) => void;
  onRefresh: () => void;
};
export function BookingBoard({
  view,
  bookings,
  status,
  priority,
  page,
  pending,
  setStatus,
  setPriority,
  setPage,
  onAction,
  onDetails,
  onRefresh,
}: BookingBoardProps) {
  return (
    <section className="min-w-0" aria-label="Booking board">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            {view === "history" ? "Past bookings" : "Booking board"}
          </h2>
          <span className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] text-stone-500">
            {bookings?.pagination.total ?? "—"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={priority}
            onValueChange={(value) => {
              setPriority(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by priority"
              className="h-8! w-[128px] rounded-lg bg-white text-[11px]"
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
            variant="outline"
            size="icon-sm"
            aria-label="Refresh bookings"
            onClick={() => {
              onRefresh();
            }}
            className="rounded-lg bg-white"
          >
            <RefreshCw className="size-3.5 text-stone-500" />
          </Button>
        </div>
      </div>
      <div
        className="mb-5 flex gap-1 overflow-x-auto border-b border-stone-200 pb-0.5"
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
        ).map((item) => (
          <button
            key={item}
            onClick={() => {
              setStatus(item);
              setPage(1);
            }}
            aria-pressed={status === item}
            className={cn(
              "shrink-0 border-b-2 px-2.5 py-2.5 text-[10px] font-medium transition-colors",
              status === item
                ? "border-red-600 text-red-700"
                : "border-transparent text-stone-400 hover:text-stone-700",
            )}
          >
            {item === "active"
              ? "All active"
              : statusLabels[item as BookingStatus]}
          </button>
        ))}
      </div>
      {!bookings ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[310px] rounded-xl" />
          ))}
        </div>
      ) : bookings.data.length === 0 ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white px-6 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-stone-50">
            <CheckCheck className="size-5 text-stone-400" />
          </div>
          <h3 className="text-sm font-semibold">
            {view === "history"
              ? "No trips to show yet"
              : "All clear in this view"}
          </h3>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-stone-400">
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
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {bookings.data.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              pending={pending.has(booking.id)}
              onAction={(id, next) => {
                onAction(id, next);
              }}
              onDetails={onDetails}
            />
          ))}
        </div>
      )}
      {bookings && bookings.pagination.total > 0 && (
        <div className="mt-5 flex items-center justify-between text-[11px] text-stone-400">
          <span>
            Showing {bookings.data.length ? (page - 1) * 6 + 1 : 0}–
            {bookings.data.length
              ? Math.min(page * 6, bookings.pagination.total)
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
              <ChevronLeft className="size-3" />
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
              <ChevronRight className="size-3" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
