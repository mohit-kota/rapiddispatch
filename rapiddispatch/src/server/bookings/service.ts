import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/domain/errors";
import {
  distanceKm,
  estimateEtaMinutes,
  rankAvailableAmbulances,
} from "@/lib/domain/assignment";
import { assertTransition } from "@/lib/domain/status";
import type { Booking, BookingList, BookingStatus } from "@/lib/domain/types";
import type { BookingQuery, CreateBookingInput } from "@/lib/domain/validation";
import type { Database } from "../db";
import { recordNotification } from "../queue/outbox";
import { bookingInclude, toAmbulance, toBooking } from "./mapper";
import { getBooking, lockBooking } from "./repository";

export { getBooking } from "./repository";

export async function createBooking(
  db: Database,
  input: CreateBookingInput,
): Promise<Booking> {
  const { pickup, ...details } = input;
  const booking = await db.booking.create({
    data: {
      id: randomUUID(),
      ...details,
      pickupLatitude: pickup.latitude,
      pickupLongitude: pickup.longitude,
      history: { create: { status: "requested" } },
    },
    include: bookingInclude,
  });
  return toBooking(booking);
}
export async function listBookings(
  db: Database,
  query: BookingQuery,
): Promise<BookingList> {
  const where: Prisma.BookingWhereInput = {
    ...(query.status === "active"
      ? { status: { notIn: ["completed", "cancelled"] } }
      : query.status
        ? { status: query.status }
        : {}),
    ...(query.priority && { priority: query.priority }),
  };
  return db.$transaction(
    async (tx) => {
      const total = await tx.booking.count({ where });
      const records = await tx.booking.findMany({
        where,
        include: bookingInclude,
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return {
        data: records.map(toBooking),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: Math.ceil(total / query.pageSize),
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function assignBooking(
  db: Database,
  id: string,
): Promise<Booking> {
  return db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, id);
    assertTransition(booking.status, "assigned");
    const candidates = rankAvailableAmbulances(
      (await tx.ambulance.findMany({ where: { status: "available" } })).map(
        toAmbulance,
      ),
      booking.pickup,
      booking.priority,
    );
    for (const candidate of candidates) {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM ambulances WHERE id = ${candidate.id}::uuid AND status = 'available' FOR UPDATE SKIP LOCKED`;
      if (!locked.length) continue;
      const distance = distanceKm(candidate, booking.pickup);
      await tx.ambulance.update({
        where: { id: candidate.id },
        data: { status: "busy" },
      });
      await tx.booking.update({
        where: { id },
        data: {
          status: "assigned",
          assignedAmbulanceId: candidate.id,
          distanceKm: distance,
          etaMinutes: estimateEtaMinutes(distance),
          updatedAt: new Date(),
          history: { create: { status: "assigned" } },
        },
      });
      await recordNotification(tx, {
        id: randomUUID(),
        bookingId: id,
        type: "booking.assigned",
        patientName: booking.patientName,
        phone: booking.phone,
        vehicleNumber: candidate.vehicleNumber,
      });
      return getBooking(tx, id);
    }
    throw new AppError(
      409,
      "No ambulance is available right now. Please try again shortly.",
    );
  });
}
export async function changeBookingStatus(
  db: Database,
  id: string,
  status: BookingStatus,
): Promise<Booking> {
  return db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, id);
    assertTransition(booking.status, status);
    if (status === "assigned")
      throw new AppError(
        409,
        "Use the assign endpoint to select an ambulance.",
      );
    await tx.booking.update({
      where: { id },
      data: { status, updatedAt: new Date(), history: { create: { status } } },
    });
    if (
      (status === "completed" || status === "cancelled") &&
      booking.assignedAmbulance
    ) {
      await tx.ambulance.update({
        where: { id: booking.assignedAmbulance.id },
        data: { status: "available" },
      });
    }
    if (status === "completed" && booking.assignedAmbulance) {
      await recordNotification(tx, {
        id: randomUUID(),
        bookingId: id,
        type: "booking.completed",
        patientName: booking.patientName,
        phone: booking.phone,
        vehicleNumber: booking.assignedAmbulance.vehicleNumber,
      });
    }
    return getBooking(tx, id);
  });
}
