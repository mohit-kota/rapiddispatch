import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { Pool } from "pg";
import { SpanKind } from "@opentelemetry/api";
import { withSpan } from "./observability/tracing";

const globalForDb = globalThis as unknown as {
  dispatchPool?: Pool;
  dispatchDb?: Database;
};
export type Database = ReturnType<typeof createDb>;
export type Transaction = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];
export function createDb(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 20000,
    }),
  }).$extends({
    query: {
      $allOperations({ model, operation, args, query }) {
        return withSpan(
          `db.${model ?? "raw"}.${operation}`,
          () => query(args),
          {
            kind: SpanKind.CLIENT,
            attributes: {
              "db.system.name": "postgresql",
              "db.operation.name": operation,
              ...(model && { "db.collection.name": model }),
            },
          },
        );
      },
    },
  });
}
export function getDb(): Database {
  if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL is required. See .env.example.");
  return (globalForDb.dispatchDb ??= createDb(process.env.DATABASE_URL));
}

export function getPool(): Pool {
  if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL is required. See .env.example.");
  return (globalForDb.dispatchPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 20000,
  }));
}
