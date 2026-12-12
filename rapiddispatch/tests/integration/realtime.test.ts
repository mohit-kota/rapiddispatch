import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { Client } from "pg";
import { WebSocket, WebSocketServer } from "ws";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { DispatchHub } from "@/server/realtime/hub";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Use a dedicated _test database");
const writer = new Client({ connectionString: url });
const id = randomUUID();
const servers: WebSocketServer[] = [];
const browsers: WebSocket[] = [];
const frames: string[][] = [];

beforeAll(async () => {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    {
      env: { ...process.env, DATABASE_URL: url },
    },
  );
  await writer.connect();
  await writer.query(
    "INSERT INTO ambulances(id, vehicle_number, type, latitude, longitude) VALUES($1,$2,'BLS',17.4,78.4)",
    [id, `SOCKET-${id}`],
  );
  // Separate hubs model dispatchers landing on different function instances.
  for (let i = 0; i < 2; i++) {
    const hub = new DispatchHub(url!);
    const server = new WebSocketServer({ port: 0 });
    server.on("connection", (socket) => hub.attach(socket));
    await once(server, "listening");
    servers.push(server);
    const browser = new WebSocket(
      `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    );
    const messages: string[] = [];
    browser.on("message", (data) => messages.push(data.toString()));
    browsers.push(browser);
    frames.push(messages);
  }
  await vi.waitFor(() =>
    expect(
      frames.every((messages) => messages.includes('{"type":"ready"}')),
    ).toBe(true),
  );
});
afterAll(async () => {
  for (const browser of browsers) browser.terminate();
  await Promise.all(
    servers.map(
      (server) => new Promise<void>((resolve) => server.close(() => resolve())),
    ),
  );
  await writer.query("DELETE FROM ambulances WHERE id=$1", [id]);
  await writer.end();
});

it("broadcasts once per commit to every instance, with no data and no rolled-back events", async () => {
  for (const messages of frames) messages.length = 0;
  await writer.query("BEGIN");
  await writer.query("UPDATE ambulances SET latitude=17.5 WHERE id=$1", [id]);
  // Wait for the backend round trip; the mutation remains uncommitted.
  await writer.query("SELECT pg_sleep(0.1)");
  expect(frames).toEqual([[], []]);
  await writer.query("ROLLBACK");
  await writer.query("SELECT pg_sleep(0.1)");
  expect(frames).toEqual([[], []]);
  await writer.query("BEGIN");
  await writer.query("UPDATE ambulances SET latitude=17.6 WHERE id=$1", [id]);
  await writer.query("UPDATE ambulances SET latitude=17.7 WHERE id=$1", [id]);
  await writer.query("COMMIT");
  await expect
    .poll(() => frames.map((messages) => messages.length))
    .toEqual([1, 1]);
  expect(frames).toEqual([
    ['{"type":"dispatch.changed"}'],
    ['{"type":"dispatch.changed"}'],
  ]);
});

it("closes clients that send mutation messages", async () => {
  const closed = once(browsers[0], "close");
  browsers[0].send('{"type":"assign"}');
  expect((await closed)[0]).toBe(1008);
});

it("disconnects clients when LISTEN fails so they can reconnect and resync", async () => {
  const closed = once(browsers[1], "close");
  await writer.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=current_database() AND application_name='rapiddispatch-realtime'",
  );
  await closed;
  expect(browsers[1].readyState).toBe(WebSocket.CLOSED);
});
