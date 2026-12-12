import { NextResponse } from "next/server";
import { idSchema } from "@/lib/domain/validation";
import { getBooking } from "@/server/bookings/service";
import { getDb } from "@/server/db";
import { route } from "@/server/http";

export const GET = route(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json(await getBooking(getDb(), idSchema.parse(id)));
  },
);
