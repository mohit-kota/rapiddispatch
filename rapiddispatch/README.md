# RapidDispatch

Ambulance booking and dispatch for one city, built for the RED.Health SDE 1 take-home assignment. Next.js App Router supplies both the React dispatcher UI and the Node.js REST API. TypeScript is strict throughout. All seeded patient information is fictional.

## Run everything with Docker

From this directory:

```sh
docker compose up --build
```

Open **http://localhost:3000**. Compose starts PostgreSQL, runs migrations and an idempotent seed, then starts the production app and a separate notification worker. No `.env` file or local Node installation is needed for Docker. First boot seeds 12 ambulances across Hyderabad and six fictional bookings at different stages.

```sh
docker compose logs -f worker   # simulated SMS notifications
docker compose down            # keep database volume
```

The database is bound only to localhost on port **54329**. The development credentials in Compose are for this local assignment. Re-running setup never resets existing trips or ambulance availability.

## Develop locally

Use Node **22.18+ (22.x)**, npm, and Docker:

```sh
npm ci
cp .env.example .env
docker compose up -d db
npm run db:migrate
npm run db:seed -- --demo
npm run dev
```

Development and production builds both use **Turbopack**. Components in `src/components/ui` are generated from **shadcn/ui**, with Radix primitives and Tailwind CSS. SWR handles polling every five seconds, refresh on focus, and revalidation after actions. There is no separate frontend API origin to configure.

For a separate worker during local development, set `NOTIFICATION_MODE=worker` in `.env` and run `npm run worker` in another terminal. Otherwise, `after()` invokes the consumer after assignment and completion responses.

## Tests and checks

```sh
npm run check             # lint, strict TypeScript, unit tests
npm run test:coverage     # backend domain and in-memory queue coverage
npm run format:check
npm run build
```

Integration tests use **real PostgreSQL**, including actual transactions, row locks, and the unique index. They truncate only the dedicated test database; the runner refuses a URL whose database name does not end in `_test`.

```sh
docker compose exec -T db createdb -U dispatch rapiddispatch_test
TEST_DATABASE_URL=postgresql://dispatch:dispatch@localhost:54329/rapiddispatch_test npm run test:integration
```

Run `createdb` only once. The integration suite installs its schema on first use.

```sh
npx playwright install chromium
npm run test:e2e
```

Browser tests run against the seeded development database. They create fictional test trips, complete or cancel them, and leave their history available. Start the database, migrate and seed before running them. Playwright starts Next.js automatically if needed. Both desktop and mobile Chromium are covered. To use an existing Chrome installation, run `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. Set `PLAYWRIGHT_BASE_URL` and `PLAYWRIGHT_SERVER_COMMAND` to target a different local port or production server.

Verified locally: **85 unit tests**, **22 PostgreSQL integration tests**, and **10 desktop/mobile browser tests** pass. Domain rules and the in-memory queue/consumer have 100% line and branch coverage. Production builds, fresh-volume Compose startup, the separate worker, and `after()` notification delivery were also checked.

Coverage includes every pair of booking statuses (49 combinations), cancellation eligibility, nearest-vehicle ranking, ALS preference and BLS fallback, input validation, notification retries, competing assignments, same-booking double clicks, duplicate-assignment constraint enforcement, history, filtering, pagination, and competing consumers. Browser checks cover the whole trip, cancellation, validation, cross-dispatcher polling, API errors, and mobile layout.

The repository-level GitHub Actions workflow runs formatting, lint, TypeScript, coverage, PostgreSQL integration tests, a production build, and browser tests. If publishing this subdirectory as its own repository, copy `../.github/workflows/ci.yml` into it and remove its `rapiddispatch/` working-directory/path prefixes.

## API

The canonical API prefix is `/api`. Rewrites also expose the assignment's exact `/bookings` and `/ambulances` paths.

| Method | Path                          | Behavior                                                |
| ------ | ----------------------------- | ------------------------------------------------------- |
| POST   | `/api/bookings`               | Validate and create; returns 201 and a Location header  |
| GET    | `/api/bookings`               | Filter by status/priority and paginate                  |
| GET    | `/api/bookings/:id`           | Booking, assigned vehicle, and complete status history  |
| POST   | `/api/bookings/:id/assign`    | Assign nearest eligible available ambulance             |
| PATCH  | `/api/bookings/:id/status`    | Advance exactly one step, or cancel where allowed       |
| GET    | `/api/ambulances`             | Fleet and current availability                          |
| GET    | `/api/summary`                | All-time counts and average requested-to-pickup minutes |
| GET    | `/api/health`                 | Database/schema readiness; 200 or 503                   |
| GET    | `/api/internal/notifications` | Protected consumer endpoint for retries                 |

```sh
curl -X POST http://localhost:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -d '{"patientName":"Asha Demo","phone":"+919000000000","pickup":{"latitude":17.4326,"longitude":78.4071},"pickupLabel":"Jubilee Hills","destinationHospital":"Apollo Hospital, Jubilee Hills","priority":"critical"}'

curl 'http://localhost:3000/api/bookings?status=active&priority=critical&page=1&pageSize=6'
```

`status` accepts a booking status or `active`; `priority` accepts `critical`, `urgent`, or `normal`. Pagination defaults to page 1, size 12; maximum size is 100. Critical bookings sort first, then urgent, then normal; within a priority, oldest requests come first. Invalid input returns 400 with field details, missing bookings return 404, and invalid moves/no available ambulance return 409. Unexpected errors return a generic 500 without exposing database details.

## Status and assignment decisions

```text
requested -> assigned -> en_route -> at_pickup -> to_hospital -> completed
     |           |           |            |
     +-----------+-----------+------------+-> cancelled
```

Only the assignment endpoint can perform `requested -> assigned`; a generic status PATCH cannot bypass vehicle allocation. Completed and cancelled bookings are terminal. Cancellation is forbidden from `to_hospital` onward. Completion/cancellation releases the ambulance in the same transaction and retains its historical association with the trip.

A critical request chooses the nearest **available ALS**, even if a BLS is closer. If no ALS is available, it falls back to the nearest BLS. Urgent/normal requests use the nearest available vehicle of either type. Distance uses Haversine kilometres; equal distances use a stable ID tie break. There is no claim of road ETA or live GPS tracking.

Assignment locks the booking, ranks free candidates, and locks a candidate with `FOR UPDATE SKIP LOCKED` before reserving it. A competing dispatcher can try the next vehicle. Two clicks on one booking serialize and the later click returns 409. A partial unique index independently prevents one ambulance from belonging to two active bookings. Status changes lock the same booking row, so stale or simultaneous moves cannot skip stages or add duplicate history.

## Notifications

`NotificationQueue` has `publish` and `consume` operations. The in-memory implementation is used in unit tests. The app uses a small **PostgreSQL-backed queue** so no extra AWS credentials or LocalStack service is required and queued events survive serverless restarts. This follows the assignment's queue-interface option while using the already-required database for persistence.

Assignment/completion insert an event in the **same transaction** as the booking change. A separate consumer formats and logs the simulated SMS. Consumers claim rows with `FOR UPDATE SKIP LOCKED`, mark successful events processed, and leave failed batches pending. Delivery is **at least once**: if a process stops after logging but before commit, a retry may log the same event again. Every message includes a stable event ID for deduplication.

Docker runs `scripts/worker.ts` in a separate service. Vercel uses the same consumer after responses via Next.js `after()`; the database remains the durable queue. A protected daily cron retries pending messages. `after()` is best-effort, so failed delivery can wait until the next event or retry run. For tighter delivery guarantees, use a frequent worker/scheduler. An SQS adapter can implement the queue interface; its publish/ack and database transaction boundary would need an outbox relay. Actual SQS/Lambda deployment is not included.

## Import into Vercel

1. Push this repository to GitHub without squashing its implementation commits. Import it in Vercel with **Root Directory = `rapiddispatch`**, **Framework Preset = Next.js**, **Node.js = 22.x**, and **Build Command = `npm run build`**. If this app is the repository root, use `.` instead.
2. Connect a hosted PostgreSQL database. Use a provider's **pooled, TLS-enabled** connection URL for runtime. Set the server-only `DATABASE_URL` in Vercel; do not prefix it with `NEXT_PUBLIC_`. Vercel's [Postgres documentation](https://vercel.com/docs/postgres) describes connecting a database through the Marketplace.
3. Set `NOTIFICATION_MODE=after` and `CRON_SECRET` to a long random secret, for example one generated locally with `openssl rand -hex 32`. Do not commit secrets.
4. Before serving traffic, run `npm run db:migrate` and `npm run db:seed -- --demo` against the hosted database from a trusted local shell. Supply `DATABASE_URL` through your local environment. For migrations, use a direct database URL if your pooler does not support session-level advisory locks. Migrations are explicit, not a side effect of each build or preview deploy.
5. Deploy, visit `/api/health`, then create/assign/complete a fictional trip and check function logs for SMS messages. Ensure the reviewer can access any deployment protection you enable. Preview deployments should use a separate development database.

`vercel.json` schedules retry consumption daily at 00:00 UTC (05:30 IST). The normal path processes messages immediately after a successful mutation. The daily schedule fits [Hobby cron scheduling limits](https://vercel.com/docs/cron-jobs/usage-and-pricing#hobby-scheduling-limits); on a suitable plan, use `* * * * *` for faster retries. Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically; the endpoint denies calls with an absent or wrong token. See [securing cron jobs](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs).

The app has no dispatcher authentication because it was not required. It is an assignment demo for fictional data, not a production emergency system. Keep a shared review deployment protected if needed.

## Code map

- `src/lib/domain`: shared types, request schemas, status rules and distance/ranking functions.
- `src/server/bookings.ts`: transaction boundaries and parameterized SQL for booking operations.
- `src/server/queue`: queue contract, implementations and consumer.
- `src/app/api`: thin HTTP handlers with consistent errors.
- `src/components/dispatch`: booking form, board, details, fleet and data fetching.
- `db/migrations`, `scripts`: schema, idempotent setup, seed and worker.

Plain `pg` keeps row-lock behavior visible and avoids an ORM layer for a handful of tables. API logic stays outside Next.js handlers so it can be tested directly against PostgreSQL. There is one app to deploy and no cross-origin configuration.

## Known gaps and next improvements

- Add dispatcher authentication, authorization, audit identity and rate limiting before any real use.
- Add an SQS outbox relay, per-event backoff, dead-letter handling and real SMS delivery with deduplication.
- Fleet positions are seeded; road routing, GPS updates and ETA are outside the core scope.
- The summary is all-time, not the optional daily-report endpoint. No Lambda/SQS infrastructure or screen recording is included.
- Polling is intentionally simple; cursor pagination and push updates would suit a larger dispatch operation.
- Keep the hosted database near the Vercel execution region and monitor connection limits before scaling.

## AI usage note (review before submitting)

1. OpenAI Codex generated the initial application, database schema and UI implementation.
2. Codex translated the assignment requirements into status, assignment and validation rules.
3. Codex generated unit, PostgreSQL integration and browser tests.
4. Codex used the shadcn CLI to install the UI primitives.
5. Automated checks caught type mismatches and a React polling-hook issue; the implementation was corrected.
6. Database concurrency tests checked the locking strategy instead of relying on mocked assignment behavior.
7. The candidate must review the code and describe their own corrections and decisions honestly before submission.
