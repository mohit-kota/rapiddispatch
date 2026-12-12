import assert from "node:assert/strict";

// Exercise the deployed artifact, including CommonJS logging dependencies in ESM.
process.env.LOG_LEVEL = "silent";
process.env.OTEL_SDK_DISABLED = "true";
const { handler } = await import("../dist/notification-consumer/index.mjs");
assert.deepEqual(
  await handler({
    Records: [
      {
        messageId: "valid",
        body: JSON.stringify({
          id: "10000000-0000-4000-8000-000000000001",
          bookingId: "20000000-0000-4000-8000-000000000001",
          type: "booking.completed",
          patientName: "Bundle Demo",
          phone: "+919000000000",
          vehicleNumber: "DEMO-1",
        }),
      },
      { messageId: "invalid", body: "not json" },
    ],
  }),
  { batchItemFailures: [{ itemIdentifier: "invalid" }] },
);
console.info("Bundled Lambda consumer verified.");
