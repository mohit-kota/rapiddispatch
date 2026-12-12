import { z } from "zod";
import type { Document } from "fumadocs-openapi";
import {
  createBookingSchema,
  updateStatusSchema,
} from "@/lib/domain/validation";
import { bookingStatuses, priorities } from "@/lib/domain/types";
import {
  ambulanceSchema,
  bookingListSchema,
  bookingSchema,
  dailySummarySchema,
  errorSchema,
  summarySchema,
} from "./schemas";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const jsonResponse = (schema: object, description = "Successful response") => ({
  description,
  headers: {
    "X-Request-ID": {
      description: "Request correlation ID, also included in server logs.",
      schema: { type: "string" as const },
    },
    "X-Trace-ID": {
      description:
        "OpenTelemetry trace ID when tracing is enabled; sampled traces can be opened in Jaeger.",
      schema: { type: "string" as const },
    },
  },
  content: { "application/json": { schema } },
});
const errors = {
  "400": jsonResponse(ref("Error"), "Invalid input"),
  "404": jsonResponse(ref("Error"), "Record not found"),
  "409": jsonResponse(
    ref("Error"),
    "Invalid transition, concurrent update or no free ambulance",
  ),
  "500": jsonResponse(ref("Error"), "Unexpected error"),
  "503": jsonResponse(ref("Error"), "Dependency temporarily unavailable"),
};
const idParameter = {
  name: "id",
  in: "path" as const,
  required: true,
  schema: { type: "string" as const, format: "uuid" },
};
const body = (name: string) => ({
  required: true,
  content: {
    "application/json": {
      schema: ref(name),
      example:
        name === "CreateBooking"
          ? {
              patientName: "Asha Demo",
              phone: "+919000000000",
              pickup: { latitude: 17.4326, longitude: 78.4071 },
              pickupLabel: "Jubilee Hills",
              destinationHospital: "Apollo Hospital, Jubilee Hills",
              priority: "critical",
            }
          : { status: "en_route" },
    },
  },
});
type OpenApiSchema = NonNullable<
  NonNullable<Document["components"]>["schemas"]
>[string];
// These Zod schemas use only the JSON Schema subset supported by OpenAPI.
const schema = (value: z.ZodType) =>
  z.toJSONSchema(value, {
    target: "draft-2020-12",
    io: "input",
  }) as OpenApiSchema;

export const openApiDocument: Document = {
  openapi: "3.2.0",
  info: {
    title: "RapidDispatch API",
    version: "1.0.0",
    description:
      "Ambulance dispatch for Hyderabad. Use fictional patient data only. Critical requests prefer ALS; cancellation is allowed before to_hospital. All mutations are validated and atomic.",
  },
  servers: [{ url: "/api", description: "Current deployment" }],
  tags: [
    { name: "Bookings" },
    { name: "Fleet" },
    { name: "Reports" },
    { name: "Operations" },
  ],
  paths: {
    "/bookings": {
      post: {
        operationId: "createBooking",
        tags: ["Bookings"],
        summary: "Create a booking",
        requestBody: body("CreateBooking"),
        responses: {
          "201": jsonResponse(
            ref("Booking"),
            "Created; Location header points to the booking",
          ),
          ...errors,
        },
      },
      get: {
        operationId: "listBookings",
        tags: ["Bookings"],
        summary: "List and filter bookings",
        description:
          "Critical first, then urgent, then normal; oldest request first within each priority.",
        parameters: [
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: [...bookingStatuses, "active"] },
          },
          {
            name: "priority",
            in: "query",
            schema: { type: "string", enum: [...priorities] },
          },
          {
            name: "page",
            in: "query",
            schema: {
              type: "integer",
              minimum: 1,
              maximum: 100000,
              default: 1,
            },
          },
          {
            name: "pageSize",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 12 },
          },
        ],
        responses: { "200": jsonResponse(ref("BookingList")), ...errors },
      },
    },
    "/bookings/{id}": {
      get: {
        operationId: "getBooking",
        tags: ["Bookings"],
        summary: "Get booking and status history",
        parameters: [idParameter],
        responses: { "200": jsonResponse(ref("Booking")), ...errors },
      },
    },
    "/bookings/{id}/assign": {
      post: {
        operationId: "assignBooking",
        tags: ["Bookings"],
        summary: "Assign the nearest eligible ambulance",
        description:
          "Only requested bookings can be assigned. Critical bookings choose the nearest free ALS, falling back to BLS if none is free. ETA is a demo estimate at 25 km/h, not a road routing prediction.",
        parameters: [idParameter],
        responses: { "200": jsonResponse(ref("Booking")), ...errors },
      },
    },
    "/bookings/{id}/status": {
      patch: {
        operationId: "changeBookingStatus",
        tags: ["Bookings"],
        summary: "Advance or cancel a booking",
        description:
          "requested → assigned → en_route → at_pickup → to_hospital → completed. Use the assignment endpoint for requested → assigned. Cancel only from requested, assigned, en_route or at_pickup; other moves return 409.",
        parameters: [idParameter],
        requestBody: body("UpdateStatus"),
        responses: { "200": jsonResponse(ref("Booking")), ...errors },
      },
    },
    "/ambulances": {
      get: {
        operationId: "listAmbulances",
        tags: ["Fleet"],
        summary: "List the ambulance fleet",
        responses: {
          "200": jsonResponse({
            type: "object",
            properties: { data: { type: "array", items: ref("Ambulance") } },
            required: ["data"],
          }),
          ...errors,
        },
      },
    },
    "/summary": {
      get: {
        operationId: "getSummary",
        tags: ["Reports"],
        summary: "Get dispatch overview metrics",
        responses: { "200": jsonResponse(ref("Summary")), ...errors },
      },
    },
    "/reports/daily": {
      get: {
        operationId: "getDailySummary",
        tags: ["Reports"],
        summary: "Get a daily summary",
        description:
          "Counts current statuses of bookings created during the given IST calendar day. Average pickup time includes only those bookings that reached at_pickup. Day boundaries are inclusive start and exclusive end.",
        parameters: [
          {
            name: "date",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "YYYY-MM-DD. Defaults to today in Asia/Kolkata.",
          },
        ],
        responses: { "200": jsonResponse(ref("DailySummary")), ...errors },
      },
    },
    "/health": {
      get: {
        operationId: "health",
        tags: ["Operations"],
        summary: "Check database readiness",
        responses: {
          "200": jsonResponse({
            type: "object",
            properties: { status: { const: "ok", type: "string" } },
            required: ["status"],
          }),
          "503": jsonResponse({
            type: "object",
            properties: { status: { const: "unavailable", type: "string" } },
            required: ["status"],
          }),
        },
      },
    },
    "/internal/notifications": {
      get: {
        operationId: "publishNotifications",
        tags: ["Operations"],
        summary: "Retry publishing pending events to SQS",
        description:
          "Cron/operations endpoint. Publishes only; the separate worker or Lambda consumes SQS messages.",
        security: [{ CronSecret: [] }],
        responses: {
          "200": jsonResponse({
            type: "object",
            properties: { published: { type: "integer" } },
            required: ["published"],
          }),
          "401": jsonResponse(ref("Error"), "Unauthorized"),
          ...errors,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      CronSecret: {
        type: "http",
        scheme: "bearer",
        description: "Server-side CRON_SECRET",
      },
    },
    schemas: {
      CreateBooking: schema(createBookingSchema),
      UpdateStatus: schema(updateStatusSchema),
      Booking: schema(bookingSchema),
      BookingList: schema(bookingListSchema),
      Ambulance: schema(ambulanceSchema),
      Summary: schema(summarySchema),
      DailySummary: schema(dailySummarySchema),
      Error: schema(errorSchema),
    },
  },
};

export const apiOperations = Object.entries(
  openApiDocument.paths ?? {},
).flatMap(([path, item]) =>
  (["get", "post", "patch"] as const)
    .filter((method) => item?.[method])
    .map((method) => ({ path, method, operation: item![method]! })),
);
