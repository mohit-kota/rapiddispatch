import { NextResponse } from "next/server";
import { idSchema, updateStatusSchema } from "@/lib/domain/validation";
import { changeBookingStatus } from "@/server/bookings";
import { getPool } from "@/server/db";
import { route } from "@/server/http";
import { scheduleNotifications } from "@/server/notifications";

export const PATCH = route(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const { status } = updateStatusSchema.parse(await request.json());
    const booking = await changeBookingStatus(
      getPool(),
      idSchema.parse(id),
      status,
    );
    if (status === "completed") scheduleNotifications();
    return NextResponse.json(booking);
  },
);
