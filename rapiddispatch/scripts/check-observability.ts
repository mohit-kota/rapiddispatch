import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
import { WebSocket } from "ws";

const app = process.env.OBSERVABILITY_APP_URL ?? "http://localhost:3000";
const jaeger = process.env.JAEGER_URL ?? "http://localhost:16686";
for (const url of [app, jaeger]) {
  assert(
    ["localhost", "127.0.0.1"].includes(new URL(url).hostname),
    "Smoke checks must target local Docker services",
  );
}
type OtlpSpan = { name: string; traceId: string };
type TraceData = {
  resourceSpans?: {
    resource?: {
      attributes?: { key: string; value: { stringValue?: string } }[];
    };
    scopeSpans?: { spans?: OtlpSpan[] }[];
  }[];
};
async function waitFor<T>(read: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const result = await read();
    if (result) return result;
    await setTimeout(500);
  }
  throw new Error("Timed out waiting for exported telemetry");
}
const patientName = `Tracing Demo ${Date.now()}`;
const phone = "+919000009876";
const created = await fetch(`${app}/api/bookings`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    patientName,
    phone,
    pickup: { latitude: 17.43, longitude: 78.4 },
    destinationHospital: "Demo Hospital",
    priority: "critical",
  }),
});
assert.equal(created.status, 201);
const booking = (await created.json()) as { id: string };
try {
  const assigned = await fetch(`${app}/api/bookings/${booking.id}/assign`, {
    method: "POST",
  });
  assert.equal(assigned.status, 200);
  const traceId = assigned.headers.get("X-Trace-ID");
  const requestId = assigned.headers.get("X-Request-ID");
  assert.match(traceId ?? "", /^[a-f0-9]{32}$/);
  assert(requestId);
  const data = await waitFor(async () => {
    const response = await fetch(`${jaeger}/api/v3/traces/${traceId}`);
    if (!response.ok) return undefined;
    const { result: trace } = (await response.json()) as { result: TraceData };
    const spans =
      trace.resourceSpans?.flatMap(
        (resource) =>
          resource.scopeSpans?.flatMap((scope) => scope.spans ?? []) ?? [],
      ) ?? [];
    return spans.some((span) => span.name === "notifications.process")
      ? trace
      : undefined;
  });
  const resources = data.resourceSpans ?? [];
  const services = resources.flatMap(
    (resource) =>
      resource.resource?.attributes
        ?.filter((attribute) => attribute.key === "service.name")
        .map((attribute) => attribute.value.stringValue) ?? [],
  );
  const spans = resources.flatMap(
    (resource) =>
      resource.scopeSpans?.flatMap((scope) => scope.spans ?? []) ?? [],
  );
  assert(services.includes("rapiddispatch-api"));
  assert(services.includes("rapiddispatch-worker"));
  assert(spans.some((span) => span.name.startsWith("db.Booking.")));
  assert(spans.some((span) => span.name === "notifications.publish"));
  assert(!JSON.stringify(data).includes(patientName));
  assert(!JSON.stringify(data).includes(phone));

  const socket = new WebSocket("ws://localhost:3001/api/realtime", {
    origin: new URL(app).origin,
  });
  try {
    const [message] = await once(socket, "message", {
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(JSON.parse(message.toString()).type, "ready");
  } finally {
    socket.close();
  }
  await waitFor(async () => {
    const response = await fetch(`${jaeger}/api/v3/services`);
    const data = (await response.json()) as { services: string[] };
    return data.services.includes("rapiddispatch-realtime") ? true : undefined;
  });
  const logs = execFileSync(
    "docker",
    [
      "compose",
      "logs",
      "--no-color",
      "--no-log-prefix",
      "--since=2m",
      "app",
      "worker",
    ],
    { encoding: "utf8" },
  );
  const records = logs
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map(
      (line) =>
        JSON.parse(line) as {
          msg: string;
          traceId?: string;
          requestId?: string;
        },
    );
  assert(
    records.some(
      (record) =>
        record.traceId === traceId &&
        record.requestId === requestId &&
        record.msg === "http.request_completed",
    ),
  );
  assert(
    records.some(
      (record) =>
        record.traceId === traceId && record.msg === "notification.simulated",
    ),
  );
  assert(!logs.includes(patientName));
  assert(!logs.includes(phone));
  console.info(
    `Trace verified across API, Prisma, outbox/SQS and worker: ${traceId}`,
  );
  console.info(`Open ${jaeger}/trace/${traceId}`);
} finally {
  await fetch(`${app}/api/bookings/${booking.id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "cancelled" }),
  });
}
