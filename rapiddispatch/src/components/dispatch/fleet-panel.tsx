import { Ambulance as AmbulanceIcon } from "lucide-react";
import type { Ambulance } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export function FleetPanel({
  ambulances,
  error = false,
}: {
  ambulances?: Ambulance[];
  error?: boolean;
}) {
  if (!ambulances)
    return error ? (
      <p className="p-6 text-sm text-stone-600">
        Fleet could not be loaded. Use Retry above to try again.
      </p>
    ) : (
      <div
        role="status"
        aria-label="Loading fleet"
        className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-36" />
        ))}
      </div>
    );
  const available = ambulances.filter((item) => item.status === "available");
  const als = available.filter((item) => item.type === "ALS").length;
  return (
    <section className="p-6" aria-label="Ambulance fleet">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Your ambulance fleet
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            <strong className="font-semibold text-stone-900">
              {available.length} of {ambulances.length} available
            </strong>
            <span className="mx-2 text-stone-400">·</span>
            {als} ALS · {available.length - als} BLS available
          </p>
        </div>
        <p className="text-xs text-stone-500">
          Hyderabad · Last known positions
        </p>
      </div>
      <ul className="grid overflow-hidden rounded-lg border border-stone-200 bg-white md:grid-cols-2 xl:grid-cols-3">
        {ambulances.map((ambulance) => (
          <li
            key={ambulance.id}
            className="flex min-w-0 items-start gap-3 border-b border-stone-100 px-5 py-5"
          >
            <AmbulanceIcon
              className={cn(
                "mt-1 size-6 shrink-0",
                ambulance.status === "available"
                  ? "text-emerald-700"
                  : "text-stone-500",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  {ambulance.vehicleNumber}
                </p>
                <span
                  className={cn(
                    "rounded-full px-2 py-1 text-xs font-medium",
                    ambulance.status === "available"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800",
                  )}
                >
                  {ambulance.status === "available" ? "Available" : "On a trip"}
                </span>
              </div>
              <p className="mt-2 text-sm text-stone-600">
                {ambulance.type === "ALS"
                  ? "Advanced life support"
                  : "Basic life support"}{" "}
                <span className="text-xs">({ambulance.type})</span>
              </p>
              <p className="mt-2 font-mono text-xs text-stone-500">
                {ambulance.latitude.toFixed(4)},{" "}
                {ambulance.longitude.toFixed(4)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
