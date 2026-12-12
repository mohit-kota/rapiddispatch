# RapidDispatch

An ambulance booking and dispatch application for the RED.Health SDE 1 Full Stack assignment. A dispatcher can create a booking, assign an available ambulance and track the trip through to completion.

Built with strict TypeScript, Next.js, Prisma and PostgreSQL. All seeded patient information is fictional.

[Live demo](https://rapiddispatch-sigma.vercel.app) · [API reference](https://rapiddispatch-sigma.vercel.app/docs) · [OpenAPI specification](https://rapiddispatch-sigma.vercel.app/api/openapi) · [CI checks](https://github.com/mohit-kota/rapiddispatch/actions)

## Run locally

You need Git and Docker with Docker Compose. Run these commands from the repository root:

```sh
git clone https://github.com/mohit-kota/rapiddispatch.git
cd rapiddispatch
docker compose -f rapiddispatch/compose.yaml up --build
```

This starts the app, PostgreSQL, LocalStack SQS, the notification worker, the WebSocket service and Jaeger. It also applies migrations and seeds 12 ambulances across Hyderabad, plus six bookings at different stages. Docker setup does not require a local Node installation or an `.env` file.

| Open                | URL                              |
| ------------------- | -------------------------------- |
| Dispatcher          | http://localhost:3000            |
| API documentation   | http://localhost:3000/docs       |
| Health check        | http://localhost:3000/api/health |
| SQS queue dashboard | http://localhost:3999            |
| Jaeger trace viewer | http://localhost:16686           |

To see simulated notifications or stop the local services:

```sh
docker compose -f rapiddispatch/compose.yaml logs -f worker
docker compose -f rapiddispatch/compose.yaml down
```

The database volume is preserved when services stop. Seeding is idempotent and does not reset existing trips.

Databases created with the former migration runner need a [one-time Prisma baseline](rapiddispatch/README.md#existing-databases-from-the-former-migration-runner). Fresh databases use the committed Prisma migrations automatically.

### Local dashboards

Start the queue dashboard and trace viewer from the repository root:

```sh
docker compose -f rapiddispatch/compose.yaml up -d --wait localstack sqs-admin jaeger
```

- **[SQS dashboard](http://localhost:3999):** select `rapiddispatch-notifications` for the local app or `rapiddispatch-hosted-notifications` for the hosted app's local worker. The matching `-dlq` queues contain messages that exceeded the retry limit. Successful messages are consumed quickly, so queues may be empty. Port 4566 is the SQS API endpoint.
- **[Jaeger tracing](http://localhost:16686):** select `rapiddispatch-api` or `rapiddispatch-worker`, then click **Find Traces**. For the hosted notification worker, select `rapiddispatch-hosted-worker`. See the [tracing guide](rapiddispatch/README.md#tracing-and-structured-logs) to generate and inspect traces.

Both dashboards are local to this computer and require Docker to stay running. Jaeger trace history is cleared when its container restarts. Inspecting messages in SQS Admin briefly changes their visibility and increases their receive count.

## What the app does

- Creates bookings with client-side and server-side validation.
- Lists active bookings with priority ordering, status/priority filters and pagination.
- Opens trip details, history and the next permitted action in a side sheet.
- Assigns the nearest eligible free ambulance and prevents double assignment.
- Updates connected dispatcher boards through WebSockets without a page reload.
- Publishes assignment/completion events to a queue for a separate notification consumer.
- Provides trip history, fleet availability, a daily summary and an estimated pickup ETA.

## Technology

| Area              | Implementation                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------ |
| Frontend          | Next.js App Router, React, Turbopack, shadcn/ui and Tailwind CSS                           |
| Form validation   | React Hook Form with a shared Zod schema                                                   |
| Server state      | TanStack Query for loading, errors, caching and mutations                                  |
| Backend           | Next.js Node.js route handlers with separate service/repository modules                    |
| Persistence       | PostgreSQL through Prisma ORM and Prisma Migrate                                           |
| Notifications     | Queue interface, SQS adapter, LocalStack and a separate worker                             |
| Real-time updates | Native WebSockets with PostgreSQL `LISTEN`/`NOTIFY`                                        |
| Debugging         | Pino structured logs, OpenTelemetry and Jaeger                                             |
| Tests             | Vitest, React Testing Library, real PostgreSQL/LocalStack integration tests and Playwright |

## Core rules and design choices

### Booking lifecycle

```text
requested -> assigned -> en_route -> at_pickup -> to_hospital -> completed
```

Cancellation is allowed from `requested`, `assigned`, `en_route` or `at_pickup`. Other invalid transitions return **409**. Completion or cancellation releases the ambulance in the same database transaction and preserves the trip history.

### Ambulance assignment

Distance uses the Haversine formula between the ambulance and pickup coordinates. This meets the assignment's straight-line distance requirement; it does not calculate a road route or account for traffic.

Critical bookings choose the nearest available **ALS** ambulance. If none is free, the nearest available BLS ambulance is used. Urgent and normal bookings use the nearest available ambulance of either type. Equal distances use a stable ID tie break.

Assignment uses database row locks and a partial unique index so two dispatchers cannot reserve the same ambulance for separate active bookings.

### Notifications and real-time updates

```text
Booking transaction -> PostgreSQL outbox -> SQS -> separate consumer -> SMS log
```

The booking and its event commit together. The outbox holds events awaiting publication; SQS is the message queue. The worker acknowledges a message only after handling it successfully. Failed deliveries can retry and eventually reach a dead-letter queue. Delivery is at least once, so a future real SMS provider would need event-ID deduplication.

PostgreSQL notifies connected socket instances after a booking/fleet transaction commits. The browser invalidates its TanStack Query cache and reloads current data. Reconnecting clients also refresh their snapshots to recover missed changes.

## Deployment status

| Component                                    | Current location                                    |
| -------------------------------------------- | --------------------------------------------------- |
| Frontend, REST API and WebSockets            | Vercel                                              |
| PostgreSQL                                   | Neon                                                |
| Notification relay/consumer and SQS emulator | Local Docker                                        |
| Trace collector/viewer                       | Local Jaeger                                        |
| AWS SQS-triggered Lambda                     | Implemented and tested locally; not deployed to AWS |

The live demo uses `NOTIFICATION_MODE=worker`. Its local worker reads the hosted database's outbox and processes notifications through a dedicated LocalStack queue. **Docker and that worker must remain running for notification processing.** If the worker stops, unpublished events stay in PostgreSQL until it resumes.

Cloud API traces are not exported to the local Jaeger collector. Cloud requests have request-ID logs; worker and fully local app traces are available in Jaeger.

See [deployment and service inventory](DEPLOYMENT.md) for service access, the hosted-worker commands and Vercel configuration. The [application guide](rapiddispatch/README.md) contains the optional AWS SQS/Lambda setup.

## Tests

Running tests outside Docker requires **Node.js 22.19+ within the 22.x release line** and npm. Start the Docker setup above, then install the test tools:

```sh
cd rapiddispatch
npm ci
# First setup only:
cp .env.example .env
npm run check
```

`npm run check` runs ESLint, strict TypeScript and the backend/frontend unit tests.

| Suite                        | Last verified result                       | Command from the application directory              |
| ---------------------------- | ------------------------------------------ | --------------------------------------------------- |
| Backend unit tests           | 144 passed                                 | `npm run test:backend`                              |
| Frontend unit tests          | 54 passed                                  | `npm run test:frontend`                             |
| PostgreSQL integration tests | 31 passed                                  | `npm run test:integration` with `TEST_DATABASE_URL` |
| LocalStack integration tests | 5 passed                                   | `npm run test:sqs`                                  |
| Desktop/mobile browser tests | 20 passed, including against the live demo | `npm run test:e2e`                                  |

For database integration tests, create the dedicated test database once:

```sh
docker compose exec -T db createdb -U dispatch rapiddispatch_test
TEST_DATABASE_URL=postgresql://dispatch:dispatch@localhost:54329/rapiddispatch_test npm run test:integration
```

The integration runner applies migrations and truncates only the dedicated test database. It rejects database names that do not end in `_test`.

For browser tests and additional checks:

```sh
npx playwright install chromium
npm run test:e2e
npm run test:sqs
npm run test:consumer       # Execute the bundled Lambda handler
npm run test:observability  # Verify the local API-to-worker trace
npm run test:coverage
npm run format:check
```

Tests cover valid/invalid status moves, ALS preference and fallback, concurrent assignment, transaction rollback, form errors, query recovery, notification retries, socket synchronization and reconnect recovery. GitHub Actions also runs the production build and Docker smoke checks.

## Repository layout

```text
rapiddispatch/
  src/app/                  Pages and thin API route handlers
  src/components/           Dispatcher UI, shadcn components and query provider
  src/lib/                  Shared domain rules, validation, API client and contracts
  src/server/               Services, repositories, queue, sockets and observability
  prisma/                   ORM schema and versioned Prisma migrations
  scripts/                  Seed, worker and smoke checks
  tests/                    Unit, integration and browser tests
  infra/                    Optional AWS SAM queue/Lambda deployment
  compose.yaml              Complete local environment
  compose.hosted-worker.yaml Local worker for the hosted demo
DEPLOYMENT.md               Current service inventory and deployment instructions
```

## Known gaps and improvements

| Current gap                                                          | Improvement                                                                                                                                                   |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No dispatcher authentication, authorization or rate limiting         | Add login, role-based permissions, request limits and an audit trail identifying who changed each booking.                                                    |
| Hosted notifications depend on local Docker                          | Host the queue and consumer so processing continues when the laptop is off. LocalStack queues are ephemeral in the current setup.                             |
| SMS delivery is simulated and events can be delivered more than once | Integrate an SMS provider and deduplicate by event ID before sending.                                                                                         |
| Failure monitoring is limited to logs and traces                     | Add alerts for pending outbox events and dead-letter messages, publication backoff and controlled message redrive.                                            |
| Ambulance positions are seeded and ETA assumes 25 km/h               | Add live GPS and road routing to account for actual routes and traffic.                                                                                       |
| Jaeger trace history is held in memory                               | Configure persistent trace storage and a hosted collector for cloud API spans.                                                                                |
| Production load and connection limits have not been tested           | Load-test concurrent assignments and WebSockets; monitor database connections and consider cursor pagination and more targeted subscriptions as volume grows. |

## AI usage

- OpenAI Codex generated, refactored and debugged frontend and backend code.
- AI assistance covered booking workflows, ambulance assignment, validation and Prisma migrations.
- It helped build the interface with shadcn/ui, React Hook Form and TanStack Query.
- It also helped implement SQS/outbox notifications, WebSockets, logging, tracing and Docker setup.
- Codex generated backend, frontend, database, queue and browser tests.
- Test, lint, typecheck and build feedback guided fixes to concurrency, UI behavior and deployment configuration.
- Architecture and scope were refined through prompts and review, including the side sheet, Prisma Migrate and local notification/tracing services.
