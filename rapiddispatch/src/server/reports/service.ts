import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import {
  bookingStatuses,
  type BookingStatus,
  type DailySummary,
  type DispatchSummary,
} from "@/lib/domain/types";
import type { Database } from "../db";

export const reportQuerySchema = z.object({ date: z.iso.date().optional() });
export function istDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
function emptyCounts(): Record<BookingStatus, number> {
  return Object.fromEntries(
    bookingStatuses.map((status) => [status, 0]),
  ) as Record<BookingStatus, number>;
}
async function bookingCounts(
  db: Database,
  where: Prisma.BookingWhereInput = {},
) {
  const counts = emptyCounts();
  const groups = await db.booking.groupBy({
    by: ["status"],
    where,
    _count: true,
  });
  for (const group of groups)
    counts[group.status as BookingStatus] = group._count;
  return counts;
}
async function averagePickupMinutes(
  db: Database,
  range?: { start: Date; end: Date },
): Promise<number | null> {
  const filter = range
    ? Prisma.sql`AND b.created_at >= ${range.start} AND b.created_at < ${range.end}`
    : Prisma.empty;
  const [result] = await db.$queryRaw<{ average: number | null }[]>(Prisma.sql`
    SELECT avg(extract(epoch FROM (h.changed_at - b.created_at)) / 60)::float AS average
    FROM booking_status_history h JOIN bookings b ON b.id = h.booking_id
    WHERE h.status = 'at_pickup' ${filter}
  `);
  return result.average;
}
export async function getSummary(db: Database): Promise<DispatchSummary> {
  const [
    counts,
    criticalActive,
    availableAmbulances,
    totalAmbulances,
    average,
  ] = await Promise.all([
    bookingCounts(db),
    db.booking.count({
      where: {
        priority: "critical",
        status: { notIn: ["completed", "cancelled"] },
      },
    }),
    db.ambulance.count({ where: { status: "available" } }),
    db.ambulance.count(),
    averagePickupMinutes(db),
  ]);
  return {
    counts,
    criticalActive,
    availableAmbulances,
    totalAmbulances,
    averagePickupMinutes: average,
  };
}
export async function getDailySummary(
  db: Database,
  date: string,
): Promise<DailySummary> {
  const start = new Date(`${date}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 86400000);
  const where = { createdAt: { gte: start, lt: end } };
  const [counts, average] = await Promise.all([
    bookingCounts(db, where),
    averagePickupMinutes(db, { start, end }),
  ]);
  return {
    date,
    timezone: "Asia/Kolkata",
    bookingsPerStatus: counts,
    totalBookings: Object.values(counts).reduce((sum, count) => sum + count, 0),
    averagePickupMinutes: average,
  };
}
