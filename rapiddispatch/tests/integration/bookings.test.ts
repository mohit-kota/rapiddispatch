import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Pool } from "pg";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  assignBooking,
  changeBookingStatus,
  createBooking,
  getBooking,
  listBookings,
} from "@/server/bookings/service";
import { bookingSchema, dailySummarySchema } from "@/lib/openapi/schemas";
import { createDb } from "@/server/db";
import { getSummary, getDailySummary } from "@/server/reports/service";
import { publishOutbox } from "@/server/queue/outbox";
import { InMemoryQueue } from "@/server/queue/queue";
import { consumeNotifications } from "@/server/queue/consumer";
import type { BookingStatus } from "@/lib/domain/types";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error(
    "TEST_DATABASE_URL must point to a dedicated database whose name ends in _test.",
  );
const pool = new Pool({ connectionString: url, max: 15 });
const db = createDb(url);
const input = {
  patientName: "Integration Demo",
  phone: "+919000000000",
  pickup: { latitude: 17.43, longitude: 78.4 },
  pickupLabel: "Demo pickup",
  destinationHospital: "Demo Hospital",
  priority: "normal" as const,
};
async function ambulance(type = "BLS", latitude = 17.43) {
  const id = randomUUID();
  await pool.query(
    "INSERT INTO ambulances (id, vehicle_number, type, latitude, longitude) VALUES ($1, $2, $3, $4, 78.4)",
    [id, `DEMO-${id}`, type, latitude],
  );
  return id;
}
async function advanceTo(status: BookingStatus) {
  const booking = await createBooking(db, input);
  if (status === "requested") return booking;
  await assignBooking(db, booking.id);
  for (const step of [
    "assigned",
    "en_route",
    "at_pickup",
    "to_hospital",
    "completed",
  ] as const) {
    if (step !== "assigned") await changeBookingStatus(db, booking.id, step);
    if (step === status) break;
  }
  return getBooking(db, booking.id);
}
beforeAll(() => {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    {
      env: { ...process.env, DATABASE_URL: url },
    },
  );
});
beforeEach(async () => {
  await pool.query(
    "TRUNCATE notification_outbox, booking_status_history, bookings, ambulances RESTART IDENTITY CASCADE",
  );
});
afterAll(async () => {
  await db.$disconnect();
  await pool.end();
});

describe("PostgreSQL booking lifecycle", () => {
  it("creates a requested booking and records its initial history", async () => {
    const booking = await createBooking(db, input);
    expect(booking.status).toBe("requested");
    expect(booking.assignedAmbulance).toBeNull();
    expect(booking.history.map((item) => item.status)).toEqual(["requested"]);
  });
  it("completes the full lifecycle, releases the ambulance, and enqueues two events", async () => {
    const id = await ambulance();
    const booking = await advanceTo("completed");
    expect(booking.history.map((item) => item.status)).toEqual([
      "requested",
      "assigned",
      "en_route",
      "at_pickup",
      "to_hospital",
      "completed",
    ]);
    expect(
      (await pool.query("SELECT status FROM ambulances WHERE id = $1", [id]))
        .rows[0].status,
    ).toBe("available");
    expect(
      (
        await pool.query(
          "SELECT payload->>'type' AS type FROM notification_outbox ORDER BY created_at",
        )
      ).rows.map((row) => row.type),
    ).toEqual(["booking.assigned", "booking.completed"]);
    const log = vi.fn();
    const queue = new InMemoryQueue();
    expect(await publishOutbox(db, queue)).toBe(2);
    expect(await publishOutbox(db, queue)).toBe(0);
    expect(await consumeNotifications(queue, log)).toBe(2);
  });
  it.each(["requested", "assigned", "en_route", "at_pickup"] as const)(
    "cancels from %s and frees any assigned ambulance",
    async (status) => {
      const id = await ambulance();
      const booking = await advanceTo(status);
      expect(
        (await changeBookingStatus(db, booking.id, "cancelled")).status,
      ).toBe("cancelled");
      expect(
        (await pool.query("SELECT status FROM ambulances WHERE id = $1", [id]))
          .rows[0].status,
      ).toBe("available");
    },
  );
  it.each(["to_hospital", "completed"] as const)(
    "rejects cancellation from %s without changing history",
    async (status) => {
      await ambulance();
      const booking = await advanceTo(status);
      await expect(
        changeBookingStatus(db, booking.id, "cancelled"),
      ).rejects.toMatchObject({ status: 409 });
      expect((await getBooking(db, booking.id)).history).toEqual(
        booking.history,
      );
    },
  );
  it("rejects assignment through the generic status endpoint", async () => {
    const booking = await createBooking(db, input);
    await expect(
      changeBookingStatus(db, booking.id, "assigned"),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("returns 404 for a missing booking", async () => {
    await expect(assignBooking(db, randomUUID())).rejects.toMatchObject({
      status: 404,
    });
    await expect(getBooking(db, randomUUID())).rejects.toMatchObject({
      status: 404,
    });
  });
  it("rejects skipped transitions and reassignment", async () => {
    await ambulance();
    const booking = await advanceTo("assigned");
    await expect(
      changeBookingStatus(db, booking.id, "to_hospital"),
    ).rejects.toMatchObject({ status: 409 });
    await expect(assignBooking(db, booking.id)).rejects.toMatchObject({
      status: 409,
    });
  });
  it("filters and paginates with critical cases first", async () => {
    await createBooking(db, input);
    const critical = await createBooking(db, {
      ...input,
      priority: "critical",
    });
    const page = await listBookings(db, {
      status: "active",
      page: 1,
      pageSize: 1,
    });
    expect(page.data[0].id).toBe(critical.id);
    expect(page.pagination).toEqual({
      page: 1,
      pageSize: 1,
      total: 2,
      totalPages: 2,
    });
    const filtered = await listBookings(db, {
      status: "requested",
      priority: "normal",
      page: 1,
      pageSize: 10,
    });
    expect(filtered.pagination.total).toBe(1);
    const empty = await listBookings(db, {
      status: "completed",
      page: 1,
      pageSize: 10,
    });
    expect(empty.data).toEqual([]);
    expect(empty.pagination.total).toBe(0);
  });
  it("computes summary counts and pickup time", async () => {
    await ambulance();
    const booking = await advanceTo("at_pickup");
    await pool.query(
      "UPDATE bookings SET created_at = created_at - interval '10 minutes' WHERE id = $1",
      [booking.id],
    );
    const summary = await getSummary(db);
    expect(summary.counts.at_pickup).toBe(1);
    expect(summary.availableAmbulances).toBe(0);
    expect(summary.averagePickupMinutes).toBeCloseTo(10, 1);
  });
});

describe("assignment under concurrency", () => {
  it("assigns exactly one of two simultaneous bookings when only one ambulance is free", async () => {
    await ambulance();
    const bookings = await Promise.all([
      createBooking(db, input),
      createBooking(db, input),
    ]);
    const results = await Promise.allSettled(
      bookings.map((booking) => assignBooking(db, booking.id)),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.find((result) => result.status === "rejected"),
    ).toMatchObject({ reason: { status: 409 } });
    expect(
      (await pool.query("SELECT id FROM bookings WHERE status = 'assigned'"))
        .rowCount,
    ).toBe(1);
    expect(
      (await pool.query("SELECT id FROM notification_outbox")).rowCount,
    ).toBe(1);
  });
  it("assigns different vehicles to simultaneous bookings when enough vehicles exist", async () => {
    await Promise.all(Array.from({ length: 6 }, () => ambulance()));
    const bookings = await Promise.all(
      Array.from({ length: 6 }, () => createBooking(db, input)),
    );
    const assigned = await Promise.all(
      bookings.map((booking) => assignBooking(db, booking.id)),
    );
    expect(
      new Set(assigned.map((booking) => booking.assignedAmbulance?.id)).size,
    ).toBe(6);
  });
  it("serializes two assignment clicks for the same booking", async () => {
    await ambulance();
    await ambulance();
    const booking = await createBooking(db, input);
    const results = await Promise.allSettled([
      assignBooking(db, booking.id),
      assignBooking(db, booking.id),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect((await getBooking(db, booking.id)).history).toHaveLength(2);
    expect(
      (await pool.query("SELECT id FROM ambulances WHERE status = 'busy'"))
        .rowCount,
    ).toBe(1);
  });
  it("prefers a farther ALS for critical cases, then falls back to BLS", async () => {
    const bls = await ambulance();
    const als = await ambulance("ALS", 17.5);
    const critical = await createBooking(db, {
      ...input,
      priority: "critical",
    });
    expect((await assignBooking(db, critical.id)).assignedAmbulance?.id).toBe(
      als,
    );
    const second = await createBooking(db, {
      ...input,
      priority: "critical",
    });
    expect((await assignBooking(db, second.id)).assignedAmbulance?.id).toBe(
      bls,
    );
  });
  it("rolls back booking/history changes when no vehicle is free", async () => {
    const booking = await createBooking(db, input);
    await expect(assignBooking(db, booking.id)).rejects.toMatchObject({
      status: 409,
    });
    expect((await getBooking(db, booking.id)).history).toHaveLength(1);
    expect(
      (await pool.query("SELECT id FROM notification_outbox")).rowCount,
    ).toBe(0);
  });
  it("uses the unique index to reject accidental duplicate active assignments", async () => {
    const id = await ambulance();
    const first = await createBooking(db, input);
    await assignBooking(db, first.id);
    const second = await createBooking(db, input);
    await expect(
      pool.query(
        "UPDATE bookings SET assigned_ambulance_id = $2, status = 'assigned' WHERE id = $1",
        [second.id, id],
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });
  it("allows reusing a vehicle after a booking is cancelled", async () => {
    const id = await ambulance();
    const first = await advanceTo("assigned");
    await changeBookingStatus(db, first.id, "cancelled");
    const second = await createBooking(db, input);
    expect((await assignBooking(db, second.id)).assignedAmbulance?.id).toBe(id);
  });
});

describe("transactional notification outbox", () => {
  it("leaves events pending when SQS publication fails", async () => {
    await ambulance();
    await advanceTo("assigned");
    const queue = new InMemoryQueue();
    const publish = vi
      .spyOn(queue, "publish")
      .mockRejectedValueOnce(new Error("SQS unavailable"));
    await expect(publishOutbox(db, queue)).rejects.toThrow("SQS unavailable");
    expect(
      (
        await pool.query(
          "SELECT id FROM notification_outbox WHERE published_at IS NULL",
        )
      ).rowCount,
    ).toBe(1);
    expect(
      (await pool.query("SELECT id FROM bookings WHERE status = 'assigned'"))
        .rowCount,
    ).toBe(1);
    publish.mockRestore();
    expect(await publishOutbox(db, queue)).toBe(1);
    expect(await consumeNotifications(queue, vi.fn())).toBe(1);
  });
  it("prevents competing relays from publishing the same row concurrently", async () => {
    await ambulance();
    await advanceTo("assigned");
    const queue = new InMemoryQueue();
    const original = queue.publish.bind(queue);
    const publish = vi
      .spyOn(queue, "publish")
      .mockImplementation(async (event) => {
        await pool.query("SELECT pg_sleep(0.1)");
        await original(event);
      });
    const results = await Promise.all([
      publishOutbox(db, queue),
      publishOutbox(db, queue),
    ]);
    expect(results.reduce((sum, count) => sum + count, 0)).toBe(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });
  it("rolls back assignment, history and vehicle reservation if recording the event fails", async () => {
    const vehicle = await ambulance();
    const booking = await createBooking(db, input);
    await pool.query(
      "ALTER TABLE notification_outbox ADD CONSTRAINT simulate_outbox_failure CHECK (false) NOT VALID",
    );
    try {
      await expect(assignBooking(db, booking.id)).rejects.toThrow();
      expect((await getBooking(db, booking.id)).status).toBe("requested");
      expect((await getBooking(db, booking.id)).history).toHaveLength(1);
      expect(
        (
          await pool.query("SELECT status FROM ambulances WHERE id = $1", [
            vehicle,
          ])
        ).rows[0].status,
      ).toBe("available");
    } finally {
      await pool.query(
        "ALTER TABLE notification_outbox DROP CONSTRAINT simulate_outbox_failure",
      );
    }
  });
});

describe("daily report and ETA bonuses", () => {
  it("persists an ETA alongside distance when assigning a vehicle", async () => {
    await ambulance("ALS", 17.5);
    const booking = await createBooking(db, input);
    const assigned = await assignBooking(db, booking.id);
    expect(bookingSchema.safeParse(assigned).success).toBe(true);
    expect(assigned.distanceKm).toBeGreaterThan(0);
    expect(assigned.etaMinutes).toBe(
      Math.max(1, Math.ceil((assigned.distanceKm! / 25) * 60)),
    );
    expect((await getBooking(db, booking.id)).etaMinutes).toBe(
      assigned.etaMinutes,
    );
  });
  it("includes both IST day boundaries correctly and excludes adjacent days", async () => {
    for (const instant of [
      "2026-12-11T18:29:59.999Z",
      "2026-12-11T18:30:00.000Z",
      "2026-12-12T18:29:59.999Z",
      "2026-12-12T18:30:00.000Z",
    ]) {
      const booking = await createBooking(db, input);
      await db.booking.update({
        where: { id: booking.id },
        data: { createdAt: new Date(instant) },
      });
    }
    const report = await getDailySummary(db, "2026-12-12");
    expect(report.totalBookings).toBe(2);
    expect(dailySummarySchema.safeParse(report).success).toBe(true);
    expect(report.bookingsPerStatus.requested).toBe(2);
    expect(report.averagePickupMinutes).toBeNull();
    expect(report.timezone).toBe("Asia/Kolkata");
  });
  it("averages pickup time only for the selected day's bookings that reached pickup", async () => {
    await ambulance();
    const booking = await advanceTo("at_pickup");
    await db.booking.update({
      where: { id: booking.id },
      data: { createdAt: new Date("2026-12-11T20:00:00Z") },
    });
    await db.statusChange.updateMany({
      where: { bookingId: booking.id, status: "at_pickup" },
      data: { changedAt: new Date("2026-12-11T20:15:00Z") },
    });
    await createBooking(db, input);
    expect((await getDailySummary(db, "2026-12-12")).averagePickupMinutes).toBe(
      15,
    );
    expect((await getDailySummary(db, "2026-12-10")).totalBookings).toBe(0);
  });
});
