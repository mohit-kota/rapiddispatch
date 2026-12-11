import { Ambulance as AmbulanceIcon, ArrowUpRight } from "lucide-react";
import type { Ambulance } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export function FleetPanel({
  ambulances,
  expanded = false,
  onExpand,
}: {
  ambulances: Ambulance[];
  expanded?: boolean;
  onExpand?: () => void;
}) {
  const available = ambulances.filter((item) => item.status === "available");
  const als = available.filter((item) => item.type === "ALS").length;
  return (
    <section className="rounded-xl border border-stone-200 bg-white">
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
        <h2 className="text-sm font-semibold">Fleet availability</h2>
        {onExpand && (
          <button
            onClick={onExpand}
            aria-label="View full fleet"
            className="text-stone-400 hover:text-stone-800"
          >
            <ArrowUpRight className="size-4" />
          </button>
        )}
      </div>
      <div className="px-5 pt-5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl font-semibold tracking-tight">
            {available.length}
          </span>
          <span className="text-xs text-stone-400">
            / {ambulances.length} available
          </span>
        </div>
        <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-stone-100">
          <div
            className="rounded-full bg-emerald-500 transition-all"
            style={{
              width: `${ambulances.length ? (available.length / ambulances.length) * 100 : 0}%`,
            }}
          />
        </div>
        <div className="mt-3 flex gap-4 text-[11px] text-stone-500">
          <span>
            <b className="font-semibold text-stone-700">{als}</b> ALS available
          </span>
          <span>
            <b className="font-semibold text-stone-700">
              {available.length - als}
            </b>{" "}
            BLS available
          </span>
        </div>
      </div>
      <ul
        className={cn(
          "mt-4 divide-y divide-stone-100 px-5",
          expanded && "grid gap-x-8 divide-y-0 sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {ambulances.map((ambulance) => (
          <li key={ambulance.id} className="flex items-center gap-3 py-3">
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                ambulance.status === "available"
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-stone-100 text-stone-400",
              )}
            >
              <AmbulanceIcon className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-stone-700">
                {ambulance.vehicleNumber}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-400">
                {ambulance.type === "ALS"
                  ? "Advanced life support"
                  : "Basic life support"}
              </p>
            </div>
            <span
              className={cn(
                "size-1.5 rounded-full",
                ambulance.status === "available"
                  ? "bg-emerald-500"
                  : "bg-amber-500",
              )}
            />
            <span className="sr-only">{ambulance.status}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-4 border-t border-stone-100 px-5 py-3 text-[10px] text-stone-400">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-amber-500" />
          On a trip
        </span>
      </div>
    </section>
  );
}
