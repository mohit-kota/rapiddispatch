import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/domain/errors";
import type { Booking } from "@/lib/domain/types";
import type { Database } from "../db";
import { bookingInclude, toBooking } from "./mapper";

export async function getBooking(
  db: Database | Prisma.TransactionClient,
  id: string,
): Promise<Booking> {
  const row = await db.booking.findUnique({
    where: { id },
    include: bookingInclude,
  });
  if (!row) throw new AppError(404, "Booking not found.");
  return toBooking(row);
}
export async function lockBooking(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Booking> {
  // Prisma does not expose row locks; this parameterized query serializes status changes.
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE`;
  if (!locked.length) throw new AppError(404, "Booking not found.");
  return getBooking(tx, id);
}
