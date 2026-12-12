import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client, Pool } from "pg";
import { afterAll, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Use a dedicated _test database");
const admin = new Pool({ connectionString: url });
const legacyMigrations = [
  "001_initial",
  "002_notification_outbox",
  "003_assignment_eta",
  "004_realtime",
];
const migrations = [...legacyMigrations, "005_prisma_migration_history"];

function migrate(databaseUrl: string, ...args: string[]) {
  return execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", ...args],
    {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}

async function withDatabase(
  run: (client: Client, databaseUrl: string) => Promise<void>,
) {
  const name = `rapiddispatch_migrations_${randomUUID().replaceAll("-", "")}_test`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const databaseUrl = new URL(url!);
  databaseUrl.pathname = `/${name}`;
  const client = new Client({ connectionString: databaseUrl.toString() });
  try {
    await client.connect();
    await run(client, databaseUrl.toString());
  } finally {
    await client.end();
    await admin.query(`DROP DATABASE "${name}"`);
  }
}

afterAll(() => admin.end());

it("deploys all Prisma migrations on an empty database and is idempotent", async () => {
  await withDatabase(async (client, databaseUrl) => {
    migrate(databaseUrl, "deploy");
    const applied = await client.query(
      'SELECT migration_name, checksum, finished_at FROM "_prisma_migrations" ORDER BY migration_name',
    );
    expect(applied.rows.map((row) => row.migration_name)).toEqual(migrations);
    expect(applied.rows.every((row) => row.finished_at)).toBe(true);
    migrate(databaseUrl, "deploy");
    expect(
      (
        await client.query(
          'SELECT migration_name, checksum, finished_at FROM "_prisma_migrations" ORDER BY migration_name',
        )
      ).rows,
    ).toEqual(applied.rows);
    // Future generated migrations must not rewrite the existing schema.
    expect(
      migrate(
        databaseUrl,
        "diff",
        "--from-config-datasource",
        "--to-schema",
        "prisma/schema.prisma",
        "--exit-code",
      ),
    ).toContain("No difference detected");
    expect(
      (
        await client.query(
          "SELECT indexdef FROM pg_indexes WHERE indexname = 'one_active_booking_per_ambulance'",
        )
      ).rows[0].indexdef,
    ).toContain("WHERE");
    expect(
      (
        await client.query(
          "SELECT tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY tgname",
        )
      ).rows.map((row) => row.tgname),
    ).toEqual(["ambulances_changed", "bookings_changed"]);
  });
}, 60000);

it("baselines the legacy schema without changing bookings, history or outbox data", async () => {
  await withDatabase(async (client, databaseUrl) => {
    await client.query(
      "CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const migration of legacyMigrations) {
      await client.query(
        await readFile(`prisma/migrations/${migration}/migration.sql`, "utf8"),
      );
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [
        `${migration}.sql`,
      ]);
    }
    const ambulanceId = randomUUID();
    const bookingId = randomUUID();
    await client.query(
      "INSERT INTO ambulances(id, vehicle_number, type, latitude, longitude, status) VALUES ($1, 'MIGRATION-DEMO', 'ALS', 17.4, 78.4, 'busy')",
      [ambulanceId],
    );
    await client.query(
      "INSERT INTO bookings(id, patient_name, phone, pickup_latitude, pickup_longitude, destination_hospital, priority, status, assigned_ambulance_id, eta_minutes) VALUES ($1, 'Migration Demo', '+919000000000', 17.4, 78.4, 'Demo Hospital', 'critical', 'assigned', $2, 1)",
      [bookingId, ambulanceId],
    );
    await client.query(
      "INSERT INTO booking_status_history(booking_id, status) VALUES ($1, 'assigned')",
      [bookingId],
    );
    await client.query(
      "INSERT INTO notification_outbox(id, payload) VALUES ($1, $2)",
      [randomUUID(), { demo: true, bookingId, type: "booking.assigned" }],
    );
    const tables = [
      "ambulances",
      "bookings",
      "booking_status_history",
      "notification_outbox",
    ];
    async function snapshot() {
      const rows = [];
      for (const table of tables)
        rows.push((await client.query(`SELECT * FROM ${table}`)).rows);
      return rows;
    }
    const before = await snapshot();

    for (const migration of legacyMigrations)
      migrate(databaseUrl, "resolve", "--applied", migration);
    migrate(databaseUrl, "deploy");

    const after = await snapshot();
    expect(after).toEqual(before);
    expect(
      (await client.query("SELECT to_regclass('schema_migrations') AS ledger"))
        .rows[0].ledger,
    ).toBeNull();
    expect(
      (
        await client.query(
          'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name',
        )
      ).rows.map((row) => row.migration_name),
    ).toEqual(migrations);
  });
}, 60000);
