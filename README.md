# RapidDispatch — RED.Health assignment

A full-stack ambulance booking and dispatch app, built with Next.js, Turbopack, shadcn/ui, strict TypeScript, Prisma/PostgreSQL, and SQS (LocalStack locally).

The application lives in [`rapiddispatch/`](./rapiddispatch). See its [README](./rapiddispatch/README.md) for API documentation, design decisions, tests, AI usage, known gaps, and Vercel deployment steps.

Start the complete app, database, migrations, seed, socket service, notification worker, and Jaeger from this repository root:

```sh
docker compose -f rapiddispatch/compose.yaml up --build
```

Open **http://localhost:3000**. All seeded patient data is fictional.

For Vercel import, select **`rapiddispatch` as the Root Directory**. Deploy the supplied AWS SAM queue/consumer template, then supply the hosted PostgreSQL runtime/direct-listener connections and AWS publisher environment variables listed in the application README.

API reference: **http://localhost:3000/docs**. OpenAPI JSON: **http://localhost:3000/api/openapi**.

Local tracing UI: **http://localhost:16686**. Request logs and response headers include trace IDs for debugging.
