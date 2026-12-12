# Deployment and service inventory

The public assignment demo uses Vercel Hobby and Neon Free in Singapore. Notifications and Jaeger remain local by request. No AWS resources or paid hosting plans were created.

| Service                            | Location                     | URL or access                                                                                                                                                                                |
| ---------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public source and commit history   | GitHub                       | [mohit-kota/rapiddispatch](https://github.com/mohit-kota/rapiddispatch)                                                                                                                      |
| Dispatcher frontend                | Vercel                       | [Live app](https://rapiddispatch-sigma.vercel.app)                                                                                                                                           |
| REST API                           | Same Vercel project          | [Health](https://rapiddispatch-sigma.vercel.app/api/health), [bookings](https://rapiddispatch-sigma.vercel.app/api/bookings), [fleet](https://rapiddispatch-sigma.vercel.app/api/ambulances) |
| WebSockets                         | Same Vercel project          | `wss://rapiddispatch-sigma.vercel.app/api/realtime`                                                                                                                                          |
| API reference                      | Same Vercel project          | [Fumadocs](https://rapiddispatch-sigma.vercel.app/docs), [OpenAPI](https://rapiddispatch-sigma.vercel.app/api/openapi)                                                                       |
| PostgreSQL                         | Neon Free                    | [Resource dashboard](https://vercel.com/d/dashboard/integrations/neon/icfg_paxmJt6A8SBootjeImlBpPQZ/resources/store_8Xsv5fye8yvCayKt) (owner access)                                         |
| Hosted app runtime logs            | Vercel                       | [Project logs](https://vercel.com/mohit-meraeventscs-projects/rapiddispatch/logs) (owner access)                                                                                             |
| Hosted notification relay/consumer | Local Docker `hosted-worker` | Reads the Neon outbox, publishes to a dedicated LocalStack queue, and logs simulated notifications                                                                                           |
| SQS-compatible queue and DLQ       | LocalStack on this computer  | `http://localhost:4566`; queues `rapiddispatch-hosted-notifications` and `rapiddispatch-hosted-notifications-dlq`                                                                            |
| SQS queue dashboard                | Local SQS Admin              | [Queue dashboard](http://localhost:3999), including local/hosted-demo queues and their DLQs                                                                                                  |
| Trace collector and viewer         | Local Jaeger                 | [Jaeger](http://localhost:16686); OTLP/HTTP on localhost 4318                                                                                                                                |
| AWS SQS/Lambda                     | Not deployed                 | SAM template and tested Lambda bundle remain available for a later AWS deployment                                                                                                            |

Only fictional demo data belongs in this app. It has no dispatcher authentication. Deployment protection remains enabled for generated preview URLs; the stable production URL is public.

## Current notification mode

Vercel uses `NOTIFICATION_MODE=worker`. A booking and its notification event commit together in Neon. The separate local worker initiates outbound connections to Neon, relays pending events into the dedicated local queue, consumes them and exports its traces to local Jaeger. Nothing on the laptop is exposed through an inbound public tunnel.

Keep Docker and the hosted worker running for this demonstration. If the computer sleeps or the worker stops, unpublished events remain in Neon until the worker returns. LocalStack messages and Jaeger traces are ephemeral; restarting their containers can discard already-published local messages or trace history. This is a demo setup, not hosted notification delivery. Cloud API spans are not exported to localhost; cloud requests have request-ID logs, while worker and fully local app traces are available in Jaeger.

The local app's queue and worker remain separate from the hosted demo's queue and worker. The daily cloud publication cron is disabled because no hosted SQS publisher is configured.

### Start and stop the hosted worker

Create a private, git-ignored env file containing `DATABASE_URL` for the hosted database. Keep it outside the source tree or under the ignored `tmp/` directory. Do not commit or paste its value. The running setup uses a private file at `tmp/hosted-worker.env`.

From the application directory:

```sh
export HOSTED_WORKER_ENV_FILE=/absolute/path/to/private/hosted-worker.env
docker compose up -d --wait localstack sqs-admin jaeger
# Both normal and hosted-demo queues are created idempotently on LocalStack startup.
docker compose exec -T localstack sh /etc/localstack/init/ready.d/init-sqs.sh
docker compose -f compose.yaml -f compose.hosted-worker.yaml up -d --build hosted-worker
docker compose -f compose.yaml -f compose.hosted-worker.yaml logs -f hosted-worker
# Stop only the hosted worker; preserve the local app and database:
docker compose -f compose.yaml -f compose.hosted-worker.yaml stop hosted-worker
```

Running a worker keeps the hosted database active and uses its included free compute allowance. Stop it after the demonstration when notifications are not needed.

## Deployment configuration

The Vercel project is linked to this GitHub repository, with `main` as the production branch and `rapiddispatch` as its root directory. Pushes deploy automatically. Node 22, Turbopack and Prisma generation use the existing build script. Prisma migrations and idempotent demo seeding run separately against Neon; they do not run on every deployment. Use `npm run db:migrate` (`prisma migrate deploy`) against the intended hosted database. Databases created with the former runner need the [one-time baseline](rapiddispatch/README.md#existing-databases-from-the-former-migration-runner) before their first Prisma deployment; this preserves existing application data.

The currently configured local databases and hosted Neon database have completed this baseline. All five Prisma migrations are recorded; fleet, bookings, trip history and outbox data were verified unchanged. Do not repeat the baseline on these databases.

To deploy manually with the Vercel CLI from the repository root:

```sh
vercel deploy --prod --yes --local-config rapiddispatch/vercel.json --scope mohit-meraeventscs-projects
```

Use the application config explicitly when deploying from the monorepo root. The project default function region is also set to `sin1`. The first CLI deployment used `iad1`; measured mutation times of 2.6–4.8 seconds plus refresh time exceeded local test expectations. After colocating compute with Neon in `sin1`, the unchanged browser suite passed. No timing assertions were relaxed.

Secrets are stored in Vercel environment variables and private ignored local files. The deployment upload check excludes scratch directories, local env files, generated Prisma output, dependencies and build/test artifacts. The public repository contains `.env.example` with local development examples only.

## Verification

- Public production app, health, docs, OpenAPI and summary: HTTP 200.
- All 20 desktop/mobile Playwright checks passed against the public production URL, including creation, full trip lifecycle, cancellation, API failures, form errors, two-dispatcher socket synchronization and reconnect recovery.
- A separate live booking produced both assignment and completion events in the hosted outbox. The local hosted worker published and acknowledged both through LocalStack. Logs were redacted and both worker traces were retrievable from Jaeger.
- Local checks passed: 144 backend unit tests, 54 frontend unit tests, 31 real PostgreSQL integration tests, 5 real LocalStack integration tests, Lambda bundle execution, backend domain/queue coverage, lint and strict TypeScript.
- The local observability smoke test verified the complete local API → Prisma → outbox/SQS → worker trace.
- [GitHub Actions](https://github.com/mohit-kota/rapiddispatch/actions): the first public run passed all CI steps, including production build, browser tests, Docker and observability smoke checks. Later configuration/documentation commits run the same workflow.
- Existing logical commits were retained individually and their unpublished messages normalized to Conventional Commits. Deployment configuration, upload exclusions, the local hosted worker and this inventory were committed separately.
