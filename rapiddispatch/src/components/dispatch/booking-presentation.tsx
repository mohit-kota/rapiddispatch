import { Badge } from "@/components/ui/badge";
import { statusLabels } from "@/lib/domain/status";
import type { BookingStatus, Priority } from "@/lib/domain/types";

const statusStyles: Record<BookingStatus, string> = {
  requested: "border-amber-200 bg-amber-50 text-amber-800",
  assigned: "border-violet-200 bg-violet-50 text-violet-700",
  en_route: "border-blue-200 bg-blue-50 text-blue-700",
  at_pickup: "border-blue-200 bg-blue-50 text-blue-700",
  to_hospital: "border-emerald-200 bg-emerald-50 text-emerald-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-800",
  cancelled: "border-stone-200 bg-stone-100 text-stone-600",
};
const priorityStyles: Record<Priority, string> = {
  critical: "border-red-100 bg-red-50 text-red-700",
  urgent: "border-amber-100 bg-amber-50 text-amber-800",
  normal: "border-stone-200 bg-stone-100 text-stone-700",
};
export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <Badge
      variant="outline"
      className={`rounded-full px-2.5 py-1 text-[13px] font-medium ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </Badge>
  );
}
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge
      variant="outline"
      className={`rounded-full px-2.5 py-1 text-[13px] font-medium capitalize ${priorityStyles[priority]}`}
    >
      {priority}
    </Badge>
  );
}
export function shortId(id: string): string {
  return `RD-${id.slice(0, 6).toUpperCase()}`;
}
