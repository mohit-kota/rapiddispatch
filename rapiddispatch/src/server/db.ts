import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { Pool } from "pg";

const globalForDb = globalThis as unknown as {
  dispatchPool?: Pool;
  dispatchDb?: PrismaClient;
};
export type Database = PrismaClient;
export function createDb(connectionString: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 20000,
    }),
  });
}
export function getDb(): PrismaClient {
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
