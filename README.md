# RapidDispatch — RED.Health assignment

A full-stack ambulance booking and dispatch app, built with Next.js, Turbopack, shadcn/ui, strict TypeScript, and PostgreSQL.

The application lives in [`rapiddispatch/`](./rapiddispatch). See its [README](./rapiddispatch/README.md) for API documentation, design decisions, tests, AI usage, known gaps, and Vercel deployment steps.

Start the complete app, database, migrations, seed, and notification worker from this repository root:

```sh
docker compose -f rapiddispatch/compose.yaml up --build
```

Open **http://localhost:3000**. All seeded patient data is fictional.

For Vercel import, select **`rapiddispatch` as the Root Directory**. Supply a hosted PostgreSQL connection and the server-side environment variables listed in the application README.
