# RapidDispatch — RED.Health assignment

A full-stack ambulance booking and dispatch app, built with Next.js, Turbopack, shadcn/ui, strict TypeScript, Prisma/PostgreSQL, and SQS (LocalStack locally).

The application lives in [`rapiddispatch/`](./rapiddispatch). See its [README](./rapiddispatch/README.md) for API documentation, design decisions, tests, AI usage, known gaps, and Vercel deployment steps.

Live demo: **[rapiddispatch-sigma.vercel.app](https://rapiddispatch-sigma.vercel.app)**. See [deployed services and verification](DEPLOYMENT.md). The app/API/sockets run on Vercel and PostgreSQL on Neon. Notifications and Jaeger stay local, as requested.

Start the complete app, database, migrations, seed, socket service, notification worker, and Jaeger from this repository root:

```sh
docker compose -f rapiddispatch/compose.yaml up --build
```

Open **http://localhost:3000**. All seeded patient data is fictional.

For a new Vercel import, select **`rapiddispatch` as the Root Directory**. The [service inventory](DEPLOYMENT.md) describes the current free-tier hybrid setup; the application README also documents the optional AWS queue/consumer deployment.

API reference: **http://localhost:3000/docs**. OpenAPI JSON: **http://localhost:3000/api/openapi**.

Local tracing UI: **http://localhost:16686**. Request logs and response headers include trace IDs for debugging.

## Commit conventions

Use Conventional Commits with a meaningful scope, for example `feat(ui): add booking details sheet` or `fix(api): handle conflicting assignments`. Keep implementation, deployment configuration, tests and documentation in focused commits when they are separate changes. Preserve the individual commits when publishing this repository.
