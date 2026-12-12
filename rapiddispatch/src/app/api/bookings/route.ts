import { NextResponse } from "next/server";
import {
  bookingQuerySchema,
  createBookingSchema,
} from "@/lib/domain/validation";
import { createBooking, listBookings } from "@/server/bookings/service";
import { getDb } from "@/server/db";
import { route } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = route(async (request: Request) => {
  const query = bookingQuerySchema.parse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return NextResponse.json(await listBookings(getDb(), query));
});
export const POST = route(async (request: Request) => {
  const input = createBookingSchema.parse(await request.json());
  const booking = await createBooking(getDb(), input);
  return NextResponse.json(booking, {
    status: 201,
    headers: { Location: `/api/bookings/${booking.id}` },
  });
});
