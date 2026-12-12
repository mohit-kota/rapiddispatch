# RapidDispatch application guide

Start with the [main README](../README.md) for the overview, one-command setup, stack and test results. This guide covers local development and the implementation details. See [deployment and service inventory](../DEPLOYMENT.md) for the current hosted setup.

The [AI usage note](../README.md#ai-usage) describes how AI tools were used for this assignment.

Local dashboards: [SQS Admin](http://localhost:3999) and [Jaeger](http://localhost:16686). See [viewing local dashboards](../README.md#local-dashboards) for startup commands and queue/trace selection.

Ambulance booking and dispatch for one city, built for the RED.Health SDE 1 take-home assignment. Next.js App Router supplies both the React dispatcher UI and the Node.js REST API. TypeScript is strict throughout. Prisma ORM handles application persistence. All seeded patient information is fictional.

## Run everything with Docker

From this directory:

```sh
docker compose up --build
```

Open **http://localhost:3000**. Compose starts PostgreSQL and LocalStack SQS, runs migrations and an idempotent seed, then starts the production app, a WebSocket service, a separate notification worker, and Jaeger. No `.env` file or local Node installation is needed for Docker. First boot seeds 12 ambulances across Hyderabad and six fictional bookings at different stages.

```sh
docker compose logs -f worker   # simulated SMS notifications
docker compose down            # keep database volume
```

The database is bound only to localhost on port **54329**; LocalStack is bound to localhost on **4566**. The local socket service is bound to localhost on **3001**. The development credentials in Compose are for this local assignment. Re-running setup never resets existing trips or ambulance availability.

## Develop locally

Use Node **22.19+ (22.x)**, npm, and Docker:

```sh
npm ci
cp .env.example .env
docker compose up -d db localstack jaeger
npm run db:migrate
npm run db:seed -- --demo
npm run dev
```

Development and production builds both use **Turbopack**. Components in `src/components/ui` are generated from **shadcn/ui**, with Radix primitives and Tailwind CSS. Native WebSockets invalidate TanStack Query caches after committed booking/fleet changes. TanStack Query also refreshes on focus and after actions; there is no periodic polling. There is no separate frontend API origin to configure.

Run `npm run realtime` in a second terminal for socket updates with `next dev`. Keep the local `NEXT_PUBLIC_REALTIME_URL` from `.env.example`. Run `npm run worker` in a third terminal to consume local SQS messages and log the simulated SMS. With `NOTIFICATION_MODE=after` (the local/Vercel default), API requests relay pending events to SQS after responding. The worker also relays pending events as a retry path. Docker sets `NOTIFICATION_MODE=worker` so its separate worker handles both relay and consumption. There is no in-process notification delivery in the deployed API.

## Dispatcher interface

The dispatcher board uses the available page width, with no trip selected on initial load. Selecting a booking opens a dismissible right-side sheet on desktop and mobile. The sheet shows the actual contact, route, history and next valid action; close it with Escape, the close button or the backdrop. Status and priority filters, six-row pagination, fleet availability and trip history use the existing API and socket updates.

Dispatch components live in `src/components/dispatch`: `workspace-shell` owns navigation, `booking-board` owns filters and pagination, `booking-row` renders a selectable booking, `booking-details` renders the shared trip sheet, and `booking-action` uses the domain status rules. Badge presentation is shared in `booking-presentation`; responsive layout rules live in `dispatch.css`. Backend input validation also provides readable form errors.

React Hook Form owns input registration, focus, field errors and submission state. Its `zodResolver` uses the same `createBookingSchema` as the backend, including numeric coordinate validation. Server field errors are mapped with `setError`; unsuccessful submissions retain input, reopening resets the form, and pending submissions disable edits and repeat clicks. Controlled shadcn selects use `Controller`.

TanStack Query owns separate booking-list, fleet, summary and selected-trip queries, plus create/assign/status mutations. The root `QueryProvider` creates a client per mounted app. Read requests consume cancellation signals and retry once; writes are not automatically retried. Offline requests use the HTTP error normalizer rather than remaining paused. Socket reconnect/events and settled mutations invalidate all dispatch query variants. Successful mutations seed the selected-trip cache. Pending IDs are derived from the mutation cache, so simultaneous requests keep their own loading indicators. Query errors show Retry; initial failures end the skeleton state, while failed background refreshes retain visible cached data.

## Tracing and structured logs

Open **[Jaeger](http://localhost:16686)** after `docker compose up --build`. Compose runs pinned Jaeger **2.23.0** with an OTLP/HTTP receiver on localhost **4318**. Jaeger stores traces in memory for this local demo; restarting it clears that history. See the [Jaeger setup documentation](https://www.jaegertracing.io/docs/2.23/getting-started/).

**Debug a request:**

1. Make a booking or assign an ambulance. In browser DevTools → Network, copy the response's **`X-Trace-ID`**. **`X-Request-ID`** is available even when tracing is disabled.
2. In Jaeger, choose `rapiddispatch-api`, or open `http://localhost:16686/trace/<trace-id>`. Inspect API duration/status, Prisma model operations and raw-lock operation spans. Query arguments and SQL values are not attached.
3. An assignment/completion persists W3C trace context in its transactional outbox event. The publisher resumes that trace and sends its context in the SQS message. Processing and retries retain the trace ID, so `rapiddispatch-worker` appears in the same trace. The Lambda handler uses the same context protocol.
4. Follow matching JSON logs using the commands below. Request logs contain method, normalized route, status, duration, request ID, trace ID and span ID. `traceSampled: false` means the trace ID is logged but its spans were not selected for export. Socket subscribe/close logs include a connection ID; `rapiddispatch-realtime` has short subscription spans rather than one span lasting for an entire connection.

```sh
docker compose logs -f --no-log-prefix app worker realtime
# Change log verbosity when restarting services:
LOG_LEVEL=debug docker compose up -d
# Reproducible local smoke check; creates and cancels a fictional booking:
npm run test:observability
# Run the actual bundled Lambda artifact as well as its source unit tests:
npm run test:consumer
```

Pino writes JSON to stdout, which Docker captures and Vercel exposes in runtime logs. No separate log database is required. Sensitive fields are redacted, and the simulated SMS replaces the recipient name and phone. Error diagnostics retain the error type, code and stack frames, while omitting messages that can embed Prisma query arguments. Request bodies, credentials and SQL values are not added to custom spans or log records.

`src/instrumentation.ts` initializes OpenTelemetry before Next.js serves requests. The standalone worker and socket service initialize it at startup and drain buffered spans on shutdown; Lambda flushes at the end of each invocation. `@vercel/otel` provides the bounded request flush on Vercel. Custom instrumentation avoids dependency monkey-patching and works with Turbopack and the Prisma driver adapter. The bounded export queue and exporter timeout keep collector failures separate from booking writes. With no endpoint configured, trace export is disabled and structured logging continues.

For local `next dev`, keep `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` from `.env.example` and run `docker compose up -d jaeger`. Docker sets its own internal collector address. Sampling is 100% locally; `OTEL_TRACES_SAMPLER=parentbased_traceidratio` and `OTEL_TRACES_SAMPLER_ARG=0.1` select 10% of new root traces while preserving upstream decisions.

For **Vercel**, keep Jaeger or another OTLP collector on a separately hosted service reachable over HTTPS; localhost and the Docker hostname are not reachable from Vercel. Configure server-only `OTEL_EXPORTER_OTLP_ENDPOINT` (base URL) or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (full `/v1/traces` URL), optional `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_SERVICE_NAME=rapiddispatch-api`, the sampling variables and `LOG_LEVEL=info`. Header values must be percent-encoded, e.g. `Authorization=Bearer%20...`; never use a `NEXT_PUBLIC_` prefix. This setup exports OTLP/HTTP JSON. The SAM template accepts optional `TelemetryEndpoint` and secret `TelemetryHeaders` parameters for the Lambda, with 10% root sampling. Empty endpoint parameters leave trace export off. Hosted collection and Vercel flushing still need a deployed smoke check; see [Vercel's instrumentation documentation](https://vercel.com/docs/tracing/instrumentation).

The smoke check verifies an actual trace across API/Prisma/SQS/worker, checks correlated logs and redaction, and confirms that the socket service exports traces. It runs in CI against the production Docker setup. Unit tests cover parent/child spans, error status, request isolation, queue retry context, malformed context and exporter failure.

## Tests and checks

```sh
npm run check             # lint, strict TypeScript, backend + frontend unit tests
npm run test:coverage     # backend domain and in-memory queue coverage
npm run test:frontend     # React component + shared client logic unit tests
npm run format:check
npm run build
```

Integration tests use **real PostgreSQL**, including actual transactions, row locks, and the unique index. They truncate only the dedicated test database; the runner refuses a URL whose database name does not end in `_test`.

```sh
docker compose exec -T db createdb -U dispatch rapiddispatch_test
TEST_DATABASE_URL=postgresql://dispatch:dispatch@localhost:54329/rapiddispatch_test npm run test:integration
```

Run `createdb` only once. The integration suite runs `prisma migrate deploy` before testing. Its migration tests create and remove isolated temporary databases on the same test server, so the test role needs `CREATEDB`. For a database created with the former runner, follow the one-time baseline below; do not reset the main database.

```sh
npx playwright install chromium
npm run test:e2e
```

Browser tests run against the seeded development database. They create fictional test trips, complete or cancel them, and leave their history available. Start the database, migrate and seed before running them. Playwright starts Next.js and the local socket service automatically if needed. Both desktop and mobile Chromium are covered. To use an existing Chrome installation, run `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. Set `PLAYWRIGHT_BASE_URL` and `PLAYWRIGHT_SERVER_COMMAND` to target a different local port or production server.

Verified locally: **144 backend unit tests**, **54 frontend unit tests**, **31 PostgreSQL integration tests**, **5 real SQS/LocalStack integration tests**, and **20 desktop/mobile browser tests** pass. The domain rules and the in-memory queue/consumer retain full line and branch coverage. The SQS adapter and Lambda handler also have focused unit tests for acknowledgement, failure and partial-batch retry behavior. A local smoke check verified failed SQS publication, later recovery through `after()`, and consumption through the bundled Lambda handler. The SAM template passed static `cfn-lint` validation; it has not been deployed to AWS.

Run the real SQS checks after LocalStack is healthy:

```sh
docker compose up -d --wait localstack
npm run test:sqs
npm run build:consumer
```

SQS tests create and remove uniquely named test queues. They allow only a localhost LocalStack endpoint and do not purge the application's queue.

Coverage includes every pair of booking statuses (49 combinations), cancellation eligibility, nearest-vehicle ranking, ALS preference and BLS fallback, input validation, notification retries, competing assignments, same-booking double clicks, duplicate-assignment constraint enforcement, history, filtering, pagination, and competing consumers. Browser checks cover the whole trip, cancellation, validation, cross-dispatcher socket updates and reconnect recovery, API errors, and mobile layout.

The repository-level GitHub Actions workflow runs formatting, lint, TypeScript, coverage, PostgreSQL integration tests, real LocalStack SQS tests, the Lambda bundle, a production build, and browser tests. If publishing this subdirectory as its own repository, copy `../.github/workflows/ci.yml` into it and remove its `rapiddispatch/` working-directory/path prefixes.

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
| GET    | `/api/internal/notifications` | Protected SQS outbox relay for retries                  |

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

## Notifications: SQS and LocalStack

```text
Booking transaction -> PostgreSQL outbox -> SQS -> separate consumer -> SMS log
```

`SqsQueue` implements `NotificationQueue` with the AWS SDK v3. The in-memory implementation remains for isolated unit tests. LocalStack emulates SQS locally; the same adapter targets real AWS when `SQS_ENDPOINT` is omitted.

A booking change and its event record commit in one PostgreSQL transaction. The **outbox is only a publication buffer**, not the message queue or SMS consumer. The relay sends pending events to SQS and marks them published only after SQS accepts them. An unavailable SQS service therefore leaves committed bookings intact and their events pending. Competing relays use `FOR UPDATE SKIP LOCKED`.

The Docker worker relays pending events, long-polls SQS, validates messages, logs the simulated SMS, and deletes each message only after successful handling. Failed messages become visible again after the visibility timeout. Valid messages in a batch are acknowledged even when another message fails. After five failed receives, SQS moves a message to the configured dead-letter queue.

The current Vercel demo uses `NOTIFICATION_MODE=worker`: a local worker reads the hosted outbox and processes events through a separate LocalStack queue. Docker and the hosted worker must remain running for processing.

For the optional AWS deployment, set `NOTIFICATION_MODE=after` so Vercel relays events to real SQS after assignment/completion responses. The supplied SQS-triggered Lambda is the separate consumer. Its partial-batch response reports only failed message IDs. The SAM template configures the source queue, DLQ, consumer and IAM permissions; these AWS resources have not been deployed.

Delivery is **at least once**. A relay crash after SQS accepts a send but before the database commit can publish the same event again, and SQS itself can redeliver. Every message includes the stable event ID. Logging duplicates is acceptable for the assignment; a real SMS integration must deduplicate by event ID.

The local image is pinned to **LocalStack 4.14.0**, which can run without an auth token. Newer releases require authenticated usage; this pin keeps the take-home's one-command setup free of account setup. See [LocalStack's migration guidance](https://blog.localstack.cloud/localstack-single-image-next-steps/). Upgrade the image with a token if you need maintained LocalStack releases. No Docker socket is mounted because local testing uses only SQS, not Lambda emulation. LocalStack queue contents are ephemeral in this setup, so restarting its container can discard local messages; use real SQS for deployed delivery durability.

Migration `002_notification_outbox.sql` preserves the old event rows. Events already marked processed stay marked published so previously logged notifications are not sent again; pending rows are relayed to SQS.

## Vercel deployment and optional AWS notifications

The current [live deployment and service inventory](../DEPLOYMENT.md) uses Vercel, Neon and a separate local notification worker, as requested. The following AWS setup is the alternative for fully hosted notifications. LocalStack remains a local development/demo and CI service.

### AWS queue and consumer

With the AWS SAM CLI installed and an AWS deployment identity configured, build the standalone Lambda bundle and deploy its template from this directory:

```sh
npm ci
npm run build:consumer
sam deploy --template-file infra/template.yaml --guided --region ap-south-1
```

The guided deployment requests permission to create IAM resources and uploads the local Lambda artifact. It creates the source queue, its DLQ, the SQS-triggered Lambda, and a publisher managed policy. It does not create an IAM user or access keys. The outputs include `QueueUrl`, `PublisherPolicyArn`, `DeadLetterQueueUrl` and `ConsumerFunctionName`.

Grant the identity used by Vercel the output publisher policy (`sqs:SendMessage` on this queue only). The Lambda uses its own execution role with queue polling/deletion and CloudWatch logging permissions. The queue's 90-second visibility timeout is six times the Lambda's 15-second timeout, following [AWS guidance](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html). Inspect the Lambda's CloudWatch logs for simulated SMS messages. The AWS queue and Lambda have not been cloud-deployed; the frontend, API, sockets and PostgreSQL are already hosted.

### Vercel application with AWS notifications

These steps describe a new deployment with hosted AWS notifications. They are not the current hybrid demo configuration.

1. Push this repository to GitHub without squashing its implementation commits. Import it in Vercel with **Root Directory = `rapiddispatch`**, **Framework Preset = Next.js**, **Node.js = 22.x**, and **Build Command = `npm run build`**. Keep **Fluid compute enabled**, which is required for WebSockets. If this app is the repository root, use `.` instead.
2. Connect a hosted PostgreSQL database. Use a provider's **pooled, TLS-enabled** runtime URL. Set the server-only `DATABASE_URL`; do not use a `NEXT_PUBLIC_` prefix. See [Vercel's Postgres documentation](https://vercel.com/docs/postgres).
3. Configure the following server-only environment variables. Never use LocalStack's `test` credentials in a cloud deployment.

| Variable                                     | Vercel value                                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                               | Hosted PostgreSQL connection string                                                          |
| `REALTIME_DATABASE_URL`                      | Direct or session-pooled PostgreSQL URL supporting `LISTEN`; same database as `DATABASE_URL` |
| `NEXT_PUBLIC_REALTIME_URL`                   | **Omit** on Vercel; browser uses same-origin `wss://<host>/api/realtime`                     |
| `AWS_REGION`                                 | Region of the deployed SQS queue, e.g. `ap-south-1`                                          |
| `SQS_QUEUE_URL`                              | `QueueUrl` from the SAM deployment outputs                                                   |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Credentials for the publisher identity                                                       |
| `AWS_SESSION_TOKEN`                          | Also set if using temporary AWS credentials                                                  |
| `NOTIFICATION_MODE`                          | `after`                                                                                      |
| `CRON_SECRET`                                | A long random secret, e.g. generated with `openssl rand -hex 32`                             |
| `SQS_ENDPOINT`                               | **Omit**; this variable is only for LocalStack                                               |

4. Before serving traffic, run `npm run db:migrate` and `npm run db:seed -- --demo` against the hosted database from a trusted local shell. Supply `DATABASE_URL` through your local environment. Use a direct URL for migrations if the pooler does not support session-level advisory locks. Migrations do not run as a side effect of every build or preview deploy.
5. Deploy, visit `/api/health`, then open two dispatcher tabs and assign and complete a fictional trip. Confirm both boards update and the socket reconnects after the function duration limit. Check the Lambda logs for both notifications. Reviewer access must cover any deployment protection you enable. Preview deployments should have separate development resources.

The current hybrid demo has no cloud publication cron because its local worker handles the outbox. For the fully hosted AWS setup, add a **publication retry** to `vercel.json` with `"crons": [{ "path": "/api/internal/notifications", "schedule": "0 0 * * *" }]` (00:00 UTC / 05:30 IST). The protected endpoint publishes pending outbox rows to SQS and returns `{ "published": n }`; it never consumes messages. SQS retries already-published messages independently. The daily schedule fits [Hobby cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing#hobby-scheduling-limits). Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically; absent/wrong credentials are rejected. See [securing cron jobs](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs).

`after()` is best-effort. If publication fails and no new booking event arrives, the pending event can wait until the daily cron. On a suitable Vercel plan, change the schedule to `* * * * *` for shorter publication retry delays, or run the existing worker continuously against AWS. Do not run both the polling worker and Lambda against a production queue unless competing consumption is intentional.

The app has no dispatcher authentication because it was not required. This is an assignment demo with fictional data, not a production emergency system. Keep a shared review deployment protected if needed.

## Database migrations

Run commands from this application directory:

```sh
npm run db:migrate                       # prisma migrate deploy: apply committed migrations
npm run db:migrate:status                # prisma migrate status
npm run db:migrate:dev -- --name change  # prisma migrate dev: create/apply a development migration
npm run db:generate                      # regenerate the client after schema changes
```

Docker setup, CI and integration tests use `prisma migrate deploy`. Use `migrate dev` only against a development database; it uses a shadow database. Review generated SQL before committing, especially the assignment constraint and socket triggers. Deployment applies migration files without generating new ones or resetting the database.

### Existing databases from the former migration runner

Fresh databases need only `npm run db:migrate`. An existing database with the old `schema_migrations` ledger needs a one-time [Prisma baseline](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/baselining). Set `DATABASE_URL` for the intended database and inspect its legacy ledger first:

```sql
SELECT name FROM schema_migrations ORDER BY name;
```

For a database with all four legacy files applied, record those same migrations in Prisma without re-executing their SQL:

```sh
npx prisma migrate resolve --applied 001_initial
npx prisma migrate resolve --applied 002_notification_outbox
npx prisma migrate resolve --applied 003_assignment_eta
npx prisma migrate resolve --applied 004_realtime
npm run db:migrate
npm run db:migrate:status
```

Each directory name matches the legacy filename without `.sql`. Mark only migrations confirmed in the legacy ledger; if an older database has fewer entries, mark those entries and let `db:migrate` apply the remaining files. Never baseline an empty database. Migration `005_prisma_migration_history` removes only the obsolete ledger after Prisma has recorded the history; bookings, history, fleet and outbox rows are preserved. Repeat the baseline separately for any existing local, test or hosted database. No reset is required.

## Code map

- `src/lib/domain`: shared types, request schemas, status rules and distance/ranking functions.
- `prisma/schema.prisma`, `src/server/db.ts`: generated ORM models and database clients.
- `src/server/bookings`: booking services, locking repository and response mapping.
- `src/server/ambulances`, `src/server/reports`: fleet queries and overview/daily reports.
- `src/server/queue`: queue contract, implementations and consumer.
- `src/server/observability`, `src/instrumentation.ts`: OpenTelemetry initialization, context propagation, JSON logs and redaction.
- `src/server/realtime`, `src/lib/realtime.ts`: PostgreSQL fanout, socket health and browser reconnect transport.
- `src/app/api`: thin HTTP handlers with consistent errors.
- `src/components/dispatch`: booking form, board, details, fleet and data fetching.
- `prisma/migrations`: Prisma migration history, including PostgreSQL constraints, indexes and socket triggers.
- `scripts`: idempotent seed, relay/worker and smoke checks.
- `localstack`, `infra`: local SQS initialization and the AWS SAM deployment template.

Prisma 7 handles CRUD, relations and transaction boundaries through the PostgreSQL driver adapter. Parameterized SQL is limited to row locks and the pickup-time aggregate that Prisma cannot express directly. `prisma/schema.prisma` defines the ORM models; `prisma/migrations/<name>/migration.sql` contains the versioned database changes. Prisma Migrate tracks applied files in `_prisma_migrations`. PostgreSQL check constraints, partial indexes and WebSocket triggers remain in the migration SQL; preserve them when reviewing future generated migrations. Do not use `prisma db push` for this application.

Migration `003_assignment_eta` adds a nullable ETA and changes priority to a PostgreSQL enum ordered critical/urgent/normal, so pagination remains ordered in the database. API logic stays outside Next.js handlers and is exercised against a dedicated PostgreSQL test database. Vercel serves the REST API and WebSocket endpoint from one Next.js app. Docker and plain `next dev` use the separate local WebSocket service.

## API documentation

Open **`/docs`** for the Fumadocs API reference with request/response schemas and an interactive playground. The machine-readable **OpenAPI 3.2** contract is at `/api/openapi`. Request schemas come from the same Zod definitions used for validation; contract tests check required fields, and integration tests validate actual responses against response schemas. The playground targets this deployment and can create/change demo records.

Daily reporting example:

```sh
curl 'http://localhost:3000/api/reports/daily?date=2026-12-12'
```

The daily endpoint defaults to today in **Asia/Kolkata**. It counts each booking's current status for bookings created during that IST calendar day; average requested-to-pickup time excludes bookings that never reached pickup. Assignment returns persisted `distanceKm` and `etaMinutes`. The details panel labels the ETA as a demo estimate.

## Cross-check decisions

### Frontend and backend tests

Backend unit tests isolate state transitions, ranking/ETA, validation, errors, report dates, queues, Lambda and the OpenAPI contract. Frontend unit tests use React Testing Library and jsdom for form validation, action eligibility, cancellation, pagination and HTTP failures. Database-attached tests are **integration tests**, run separately against a guarded `_test` database; they cover the Prisma service, real locks, constraints, rollback and reporting boundaries. The browser suite verifies the combined application on desktop and mobile.

### Queue resilience and circuit breaker

A custom circuit breaker is not included. The AWS SDK uses explicit **standard retries, three total attempts, a 2-second connection timeout and a 15-second request timeout** (longer than the consumer's 10-second long poll). Standard retries provide exponential backoff/jitter and a retry quota; the quota suppresses retries, not every first request. See [AWS retry behavior](https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html).

Booking writes are decoupled from SQS by the transactional outbox. Consumer failures use SQS visibility retries and the DLQ. These protections fit the assignment. An in-memory circuit breaker would reset across Vercel instances and would not be shared outage protection. Add a shared breaker or longer worker backoff if sustained outages and measured traffic justify it.

### Real-time sockets

The board uses native WebSockets. Migration 004 adds statement triggers on bookings and ambulances. PostgreSQL `NOTIFY` emits only after commit, coalesces identical changes within a transaction, and reaches every listening API instance. The signal contains only `{ "type": "dispatch.changed" }`; patient data stays in the REST response. The separate SQS queue continues to deliver notifications.

Each instance shares one dedicated PostgreSQL `LISTEN` connection while dispatchers are connected. Set `REALTIME_DATABASE_URL` to a direct or **session-pooled** connection to the same database; a transaction pooler cannot preserve `LISTEN`. It falls back to `DATABASE_URL` locally. This uses PostgreSQL fanout instead of adding Redis. Budget one extra session per active socket-serving instance and check the provider's direct connection limits.

The server sends `{ "type": "ready" }` only after `LISTEN` is established. The browser refreshes its complete snapshot on ready and coalesces change bursts over 100 ms. Reconnect uses exponential backoff with jitter (up to 15 seconds plus jitter); each reconnect fetches current data, so disconnected changes are recovered. Server ping/pong and 25-second heartbeat frames detect dead connections; the browser reconnects if it hears nothing for 60 seconds. A database-listener failure disconnects sockets to force resubscription. The header distinguishes live, connecting and reconnecting states. Refresh on focus and manual refresh remain available.

On Vercel, `/api/realtime` uses the stable `upgradeWebSocket` API from `@vercel/functions` with a 300-second function duration. Vercel closes sockets when their function lifetime expires; the reconnect flow handles that. See [Vercel WebSocket documentation](https://vercel.com/docs/functions/websockets). Plain `next dev` and the standalone Docker app use `npm run realtime` on port 3001 instead; that service restricts upgrades to `REALTIME_ALLOWED_ORIGINS` (default local port-3000 origins). The Vercel route permits only its own origin. Both accept only read-only subscriptions and cap inbound payloads at 1 KiB and outbound buffering at 64 KiB. Origin checks are not dispatcher authentication.

Real PostgreSQL/socket integration tests verify fanout across two independent hubs, commit/rollback behavior, read-only enforcement and listener failure. Browser tests verify two dispatchers synchronize within three seconds and recover missed changes after disconnect. A deployed socket lifecycle check observed recycling after 315 seconds and successfully re-established the connection and PostgreSQL listener. Hosted connection limits have not been load-tested.

### Global errors

All mutation/query handlers use the central `route()` wrapper: input errors map to 400, domain/concurrency errors to 409, missing records to 404, and known dependency failures to 503. Unexpected errors return a generic 500; details remain in server logs with an `X-Request-ID` correlation value. The frontend shares one HTTP error normalizer, retains field errors, handles network/non-JSON failures, and uses route/global Next.js error boundaries with retry controls. Worker failures are logged and retried without acknowledging failed messages.

## Known gaps and next improvements

- Add dispatcher authentication, authorization, audit identity and rate limiting before any real use.
- Add real SMS delivery with event-ID deduplication, outbox publication backoff and DLQ monitoring/redrive operations.
- Fleet positions are seeded. ETA uses an assumed 25 km/h; road routing, live GPS and traffic are outside scope.
- Overview metrics are all-time; the separate daily endpoint uses IST creation-day cohorts. The SQS/Lambda template is included but has not been deployed to AWS. No screen recording is included.
- Pagination uses offsets; a larger operation may need cursors and narrower subscription topics to reduce full-board revalidation.
- Keep the hosted database near the Vercel execution region and monitor connection limits before scaling.
