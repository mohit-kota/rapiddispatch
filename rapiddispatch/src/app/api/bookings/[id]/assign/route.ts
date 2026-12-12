import { NextResponse } from "next/server";
import { idSchema } from "@/lib/domain/validation";
import { assignBooking } from "@/server/bookings/service";
import { getDb } from "@/server/db";
import { route } from "@/server/http";
import { scheduleNotifications } from "@/server/notifications";

export const POST = route(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const booking = await assignBooking(getDb(), idSchema.parse(id));
    scheduleNotifications();
    return NextResponse.json(booking);
  },
);

export const maxDuration = 60;
