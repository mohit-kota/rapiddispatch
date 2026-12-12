import type { Ambulance } from "@/lib/domain/types";
import type { Database } from "../db";
import { toAmbulance } from "../bookings/mapper";
export async function listAmbulances(db: Database): Promise<Ambulance[]> {
  return (
    await db.ambulance.findMany({ orderBy: { vehicleNumber: "asc" } })
  ).map(toAmbulance);
}
