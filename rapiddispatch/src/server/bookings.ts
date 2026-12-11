import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { AppError } from "@/lib/domain/errors";
import { distanceKm, rankAvailableAmbulances } from "@/lib/domain/assignment";
import { assertTransition } from "@/lib/domain/status";
import type {
  Ambulance,
  Booking,
  BookingList,
  BookingStatus,
  DispatchSummary,
} from "@/lib/domain/types";
import type { BookingQuery, CreateBookingInput } from "@/lib/domain/validation";
import { transaction } from "./db";
import { enqueueNotification } from "./queue/postgres-queue";

type BookingRow = Omit<Booking, "createdAt" | "updatedAt"> & {
  createdAt: Date;
  updatedAt: Date;
};
function serializeBooking(row: BookingRow): Booking {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
const ambulanceColumns = `id, vehicle_number AS "vehicleNumber", type, latitude, longitude, status`;
const bookingColumns = `b.id, b.patient_name AS "patientName", b.phone,
  json_build_object('latitude', b.pickup_latitude, 'longitude', b.pickup_longitude) AS pickup,
  b.pickup_label AS "pickupLabel", b.destination_hospital AS "destinationHospital", b.priority, b.status,
  b.distance_km AS "distanceKm", b.created_at AS "createdAt", b.updated_at AS "updatedAt",
  CASE WHEN a.id IS NULL THEN NULL ELSE json_build_object('id', a.id, 'vehicleNumber', a.vehicle_number,
    'type', a.type, 'latitude', a.latitude, 'longitude', a.longitude, 'status', a.status) END AS "assignedAmbulance",
  COALESCE((SELECT json_agg(json_build_object('status', h.status, 'changedAt', h.changed_at) ORDER BY h.id)
    FROM booking_status_history h WHERE h.booking_id = b.id), '[]'::json) AS history`;
const bookingFrom =
  "FROM bookings b LEFT JOIN ambulances a ON a.id = b.assigned_ambulance_id";

export async function getBooking(
  db: Pool | PoolClient,
  id: string,
): Promise<Booking> {
  const { rows } = await db.query<BookingRow>(
    `SELECT ${bookingColumns} ${bookingFrom} WHERE b.id = $1`,
    [id],
  );
  if (!rows[0]) throw new AppError(404, "Booking not found.");
  return serializeBooking(rows[0]);
}
async function lockBooking(client: PoolClient, id: string): Promise<Booking> {
  const locked = await client.query(
    "SELECT id FROM bookings WHERE id = $1 FOR UPDATE",
    [id],
  );
  if (!locked.rowCount) throw new AppError(404, "Booking not found.");
  return getBooking(client, id);
}
async function addHistory(
  client: PoolClient,
  id: string,
  status: BookingStatus,
): Promise<void> {
  await client.query(
    "INSERT INTO booking_status_history (booking_id, status) VALUES ($1, $2)",
    [id, status],
  );
}
export async function createBooking(
  pool: Pool,
  input: CreateBookingInput,
): Promise<Booking> {
  return transaction(pool, async (client) => {
    const id = randomUUID();
    await client.query(
      `INSERT INTO bookings
      (id, patient_name, phone, pickup_latitude, pickup_longitude, pickup_label, destination_hospital, priority)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        input.patientName,
        input.phone,
        input.pickup.latitude,
        input.pickup.longitude,
        input.pickupLabel,
        input.destinationHospital,
        input.priority,
      ],
    );
    await addHistory(client, id, "requested");
    return getBooking(client, id);
  });
}
export async function listBookings(
  pool: Pool,
  query: BookingQuery,
): Promise<BookingList> {
  const conditions: string[] = [];
  const values: (string | number)[] = [];
  if (query.status === "active")
    conditions.push("b.status NOT IN ('completed', 'cancelled')");
  else if (query.status) {
    values.push(query.status);
    conditions.push(`b.status = $${values.length}`);
  }
  if (query.priority) {
    values.push(query.priority);
    conditions.push(`b.priority = $${values.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  // One transaction gives the page and its count the same snapshot.
  return transaction(pool, async (client) => {
    await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    const count = await client.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM bookings b ${where}`,
      values,
    );
    const { rows } = await client.query<BookingRow>(
      `SELECT ${bookingColumns} ${bookingFrom} ${where}
      ORDER BY CASE b.priority WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, b.created_at, b.id
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, (query.page - 1) * query.pageSize],
    );
    const total = count.rows[0].total;
    return {
      data: rows.map(serializeBooking),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  });
}
export async function listAmbulances(pool: Pool): Promise<Ambulance[]> {
  const { rows } = await pool.query<Ambulance>(
    `SELECT ${ambulanceColumns} FROM ambulances ORDER BY vehicle_number`,
  );
  return rows;
}
export async function assignBooking(pool: Pool, id: string): Promise<Booking> {
  return transaction(pool, async (client) => {
    const booking = await lockBooking(client, id);
    assertTransition(booking.status, "assigned");
    const { rows } = await client.query<Ambulance>(
      `SELECT ${ambulanceColumns} FROM ambulances WHERE status = 'available'`,
    );
    const candidates = rankAvailableAmbulances(
      rows,
      booking.pickup,
      booking.priority,
    );
    for (const candidate of candidates) {
      // Lock one candidate at a time so unrelated dispatchers can use other vehicles.
      const locked = await client.query(
        `SELECT id FROM ambulances WHERE id = $1 AND status = 'available' FOR UPDATE SKIP LOCKED`,
        [candidate.id],
      );
      if (!locked.rowCount) continue;
      await client.query(
        "UPDATE ambulances SET status = 'busy' WHERE id = $1",
        [candidate.id],
      );
      await client.query(
        `UPDATE bookings SET status = 'assigned', assigned_ambulance_id = $2,
        distance_km = $3, updated_at = now() WHERE id = $1`,
        [id, candidate.id, distanceKm(candidate, booking.pickup)],
      );
      await addHistory(client, id, "assigned");
      await enqueueNotification(client, {
        id: randomUUID(),
        bookingId: id,
        type: "booking.assigned",
        patientName: booking.patientName,
        phone: booking.phone,
        vehicleNumber: candidate.vehicleNumber,
      });
      return getBooking(client, id);
    }
    throw new AppError(
      409,
      "No ambulance is available right now. Please try again shortly.",
    );
  });
}
export async function changeBookingStatus(
  pool: Pool,
  id: string,
  status: BookingStatus,
): Promise<Booking> {
  return transaction(pool, async (client) => {
    const booking = await lockBooking(client, id);
    assertTransition(booking.status, status);
    if (status === "assigned")
      throw new AppError(
        409,
        "Use the assign endpoint to select an ambulance.",
      );
    await client.query(
      "UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1",
      [id, status],
    );
    await addHistory(client, id, status);
    if (status === "completed" || status === "cancelled") {
      await client.query(
        "UPDATE ambulances SET status = 'available' WHERE id = $1",
        [booking.assignedAmbulance?.id],
      );
    }
    if (status === "completed" && booking.assignedAmbulance) {
      await enqueueNotification(client, {
        id: randomUUID(),
        bookingId: id,
        type: "booking.completed",
        patientName: booking.patientName,
        phone: booking.phone,
        vehicleNumber: booking.assignedAmbulance.vehicleNumber,
      });
    }
    return getBooking(client, id);
  });
}
export async function getSummary(pool: Pool): Promise<DispatchSummary> {
  const { rows } = await pool.query<
    Omit<DispatchSummary, "counts"> & {
      counts: Partial<DispatchSummary["counts"]> | null;
    }
  >(`SELECT
    (SELECT json_object_agg(status, total) FROM (SELECT status, count(*)::int AS total FROM bookings GROUP BY status) c) AS counts,
    (SELECT count(*)::int FROM bookings WHERE priority = 'critical' AND status NOT IN ('completed', 'cancelled')) AS "criticalActive",
    (SELECT count(*)::int FROM ambulances WHERE status = 'available') AS "availableAmbulances",
    (SELECT count(*)::int FROM ambulances) AS "totalAmbulances",
    (SELECT avg(extract(epoch FROM (h.changed_at - b.created_at)) / 60)::float
      FROM booking_status_history h JOIN bookings b ON b.id = h.booking_id WHERE h.status = 'at_pickup') AS "averagePickupMinutes"`);
  return {
    ...rows[0],
    counts: {
      requested: 0,
      assigned: 0,
      en_route: 0,
      at_pickup: 0,
      to_hospital: 0,
      completed: 0,
      cancelled: 0,
      ...rows[0].counts,
    },
  };
}
