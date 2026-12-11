import { NextResponse } from "next/server";
import { idSchema } from "@/lib/domain/validation";
import { assignBooking } from "@/server/bookings";
import { getPool } from "@/server/db";
import { route } from "@/server/http";
import { scheduleNotifications } from "@/server/notifications";

export const POST = route(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const booking = await assignBooking(getPool(), idSchema.parse(id));
    scheduleNotifications();
    return NextResponse.json(booking);
  },
);
