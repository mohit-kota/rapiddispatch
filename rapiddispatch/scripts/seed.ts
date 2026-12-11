import "dotenv/config";
import { getPool } from "../src/server/db";
import {
  createBooking,
  assignBooking,
  changeBookingStatus,
} from "../src/server/bookings";
import type { BookingStatus, Priority } from "../src/lib/domain/types";

const stations = [
  ["Jubilee Hills", 17.4326, 78.4071],
  ["Banjara Hills", 17.4156, 78.4347],
  ["Gachibowli", 17.4401, 78.3489],
  ["Madhapur", 17.4483, 78.3915],
  ["Secunderabad", 17.4399, 78.4983],
  ["Begumpet", 17.444, 78.4662],
  ["Kukatpally", 17.4948, 78.3996],
  ["Ameerpet", 17.4375, 78.4482],
  ["Mehdipatnam", 17.395, 78.4394],
  ["LB Nagar", 17.3457, 78.5522],
  ["Kondapur", 17.4622, 78.3568],
  ["Uppal", 17.401, 78.5602],
] as const;
async function seed(): Promise<void> {
  const pool = getPool();
  try {
    for (const [index, [, latitude, longitude]] of stations.entries()) {
      await pool.query(
        `INSERT INTO ambulances (id, vehicle_number, type, latitude, longitude)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
        [
          `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
          `TS 09 UA ${2101 + index}`,
          index % 3 === 0 ? "ALS" : "BLS",
          latitude,
          longitude,
        ],
      );
    }
    if (process.argv.includes("--demo")) {
      const count = await pool.query<{ total: number }>(
        "SELECT count(*)::int AS total FROM bookings",
      );
      if (count.rows[0].total === 0) {
        const samples: {
          name: string;
          station: number;
          priority: Priority;
          status: BookingStatus;
          hospital: string;
        }[] = [
          {
            name: "Asha Demo",
            station: 0,
            priority: "critical",
            status: "requested",
            hospital: "Apollo Hospital, Jubilee Hills",
          },
          {
            name: "Rohan Demo",
            station: 3,
            priority: "critical",
            status: "en_route",
            hospital: "Yashoda Hospital, Hitec City",
          },
          {
            name: "Meera Demo",
            station: 5,
            priority: "urgent",
            status: "assigned",
            hospital: "KIMS Hospital, Secunderabad",
          },
          {
            name: "Arjun Demo",
            station: 2,
            priority: "urgent",
            status: "at_pickup",
            hospital: "Continental Hospital, Gachibowli",
          },
          {
            name: "Kavya Demo",
            station: 8,
            priority: "normal",
            status: "to_hospital",
            hospital: "Care Hospital, Banjara Hills",
          },
          {
            name: "Dev Demo",
            station: 10,
            priority: "normal",
            status: "requested",
            hospital: "AIG Hospital, Gachibowli",
          },
        ];
        for (const [index, sample] of samples.entries()) {
          const [label, latitude, longitude] = stations[sample.station];
          const booking = await createBooking(pool, {
            patientName: sample.name,
            phone: `+91900000000${index}`,
            pickup: { latitude, longitude },
            pickupLabel: label,
            destinationHospital: sample.hospital,
            priority: sample.priority,
          });
          if (sample.status !== "requested") {
            await assignBooking(pool, booking.id);
            for (const status of [
              "en_route",
              "at_pickup",
              "to_hospital",
            ] as const) {
              if (sample.status === "assigned") break;
              await changeBookingStatus(pool, booking.id, status);
              if (status === sample.status) break;
            }
          }
        }
      }
    }
    console.info(
      "Seed complete: 12 ambulances. Demo bookings are fictional and added only to an empty database.",
    );
  } finally {
    await pool.end();
  }
}
seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
