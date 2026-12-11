import { NextResponse } from "next/server";
import { idSchema } from "@/lib/domain/validation";
import { getBooking } from "@/server/bookings";
import { getPool } from "@/server/db";
import { route } from "@/server/http";

export const GET = route(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json(await getBooking(getPool(), idSchema.parse(id)));
  },
);
