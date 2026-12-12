import { expect, test, type Page } from "@playwright/test";

async function closeTripDetails(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Trip details", exact: true });
  if (await sheet.isVisible())
    await sheet.getByRole("button", { name: "Close", exact: true }).click();
}

test("trip details open only after selecting a booking and dismiss with Escape", async ({
  page,
}) => {
  await page.goto("/");
  const details = page.getByRole("dialog", {
    name: "Trip details",
    exact: true,
  });
  await expect(page.getByTestId("booking-row").first()).toBeVisible();
  await expect(details).toHaveCount(0);
  const row = page.getByTestId("booking-row").first().getByRole("button");
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await row.click();
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(row).toBeFocused();
  await row.click();
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Close", exact: true }).click();
  await expect(details).toHaveCount(0);
});

test("dispatcher can create, assign and complete an ambulance trip", async ({
  page,
}) => {
  const patient = `Journey Demo ${Date.now()}`;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Live dispatch" }),
  ).toBeVisible();
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New booking", exact: true }).click();
  await page.getByLabel("Patient name", { exact: true }).fill(patient);
  await page.getByLabel("Phone number", { exact: true }).fill("+919000000111");
  await page.getByLabel("Priority", { exact: true }).click();
  await page
    .getByRole("option", { name: "Critical — immediate response", exact: true })
    .click();
  await page.getByLabel("Area", { exact: true }).click();
  await page
    .getByRole("option", { name: "Jubilee Hills", exact: true })
    .click();
  await page
    .getByLabel("Destination hospital", { exact: true })
    .fill("Demo Test Hospital");
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Create a booking", exact: true }),
  ).toHaveCount(0);
  const card = page.getByTestId("booking-row").filter({ hasText: patient });
  await expect(card).toBeVisible();
  const details = page.getByTestId("trip-details").filter({ visible: true });
  await expect(
    details.getByRole("heading", { name: patient, exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Assign nearest", exact: true })
    .click();
  await expect(card.getByText("ALS", { exact: true })).toBeVisible();
  for (const action of [
    "Start response",
    "Arrived at pickup",
    "Depart for hospital",
    "Complete trip",
  ]) {
    await details.getByRole("button", { name: action, exact: true }).click();
  }
  await expect(card).toHaveCount(0);
  await closeTripDetails(page);
  await page.getByRole("button", { name: "Trip history", exact: true }).click();
  const historicalCard = page
    .getByTestId("booking-row")
    .filter({ hasText: patient });
  await expect(
    page.getByRole("heading", { name: "Past bookings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completed", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  // Wait for the completed filter to replace the active board before paging.
  await expect(
    page
      .getByTestId("booking-row")
      .first()
      .getByText("Completed", { exact: true }),
  ).toBeVisible();
  while (
    !(await historicalCard.isVisible()) &&
    (await page
      .getByRole("button", { name: "Next page", exact: true })
      .isEnabled())
  ) {
    const previousFirstId = await page
      .getByTestId("booking-row")
      .first()
      .getByRole("button")
      .first()
      .textContent();
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await expect(
      page.getByTestId("booking-row").first().getByRole("button").first(),
    ).not.toHaveText(previousFirstId ?? "");
  }
  await expect(historicalCard).toBeVisible();
  await page
    .getByRole("button", { name: `View booking for ${patient}`, exact: true })
    .click();
  await expect(
    page
      .getByTestId("trip-details")
      .filter({ visible: true })
      .getByRole("heading", { name: "Trip timeline", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByTestId("trip-details")
      .filter({ visible: true })
      .getByRole("listitem")
      .filter({ hasText: "Completed" }),
  ).toBeVisible();
});

test("booking form validates missing data and supports cancellation", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New booking", exact: true }).click();
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(
    page.getByLabel("Patient name", { exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const patient = `Cancel Demo ${Date.now()}`;
  const response = await request.post("/api/bookings", {
    data: {
      patientName: patient,
      phone: "+919000000222",
      pickup: { latitude: 17.43, longitude: 78.4 },
      pickupLabel: "Demo pickup",
      destinationHospital: "Demo Hospital",
      priority: "critical",
    },
  });
  expect(response.status()).toBe(201);
  const booking = await response.json();
  await page
    .getByRole("button", { name: "Refresh bookings", exact: true })
    .click();
  await page
    .getByRole("button", { name: `View booking for ${patient}`, exact: true })
    .click();
  await page
    .getByRole("button", { name: "Cancel booking", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm cancellation", exact: true })
    .click();
  await expect(
    page
      .getByTestId("trip-details")
      .filter({ visible: true })
      .getByRole("listitem")
      .filter({ hasText: "Cancelled" }),
  ).toBeVisible();
  expect(
    (await (await request.get(`/api/bookings/${booking.id}`)).json()).status,
  ).toBe("cancelled");
});

test("socket events synchronize two dispatchers without polling or reloading", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
  const second = await page.context().newPage();
  await second.goto("/");
  await expect(second.getByText("Live updates", { exact: true })).toBeVisible();
  const patient = `Socket Demo ${Date.now()}`;
  const response = await request.post("/api/bookings", {
    data: {
      patientName: patient,
      phone: "+919000000333",
      pickup: { latitude: 17.43, longitude: 78.4 },
      destinationHospital: "Demo Hospital",
      priority: "critical",
    },
  });
  expect(response.status()).toBe(201);
  const booking = await response.json();
  try {
    const card = page.getByTestId("booking-row").filter({ hasText: patient });
    const otherCard = second
      .getByTestId("booking-row")
      .filter({ hasText: patient });
    await expect(card).toBeVisible({ timeout: 3000 });
    await expect(otherCard).toBeVisible({ timeout: 3000 });
    await otherCard.getByRole("button").click();
    await second
      .getByTestId("trip-details")
      .filter({ visible: true })
      .getByRole("button", { name: "Assign nearest", exact: true })
      .click();
    await expect(card.getByText("Assigned", { exact: true })).toBeVisible({
      timeout: 3000,
    });
  } finally {
    await request.patch(`/api/bookings/${booking.id}/status`, {
      data: { status: "cancelled" },
    });
    await second.close();
  }
});

test("socket reconnect refreshes changes missed while disconnected", async ({
  page,
  request,
}) => {
  let allowConnections = true;
  let disconnect: (() => void) | undefined;
  await page.routeWebSocket("**/api/realtime", (socket) => {
    if (!allowConnections) {
      void socket.close();
      return;
    }
    socket.connectToServer();
    disconnect = () => {
      void socket.close({ code: 1012, reason: "test reconnect" });
    };
  });
  await page.goto("/");
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
  allowConnections = false;
  disconnect!();
  await expect(page.getByText("Reconnecting", { exact: true })).toBeVisible();
  const patient = `Offline Demo ${Date.now()}`;
  const response = await request.post("/api/bookings", {
    data: {
      patientName: patient,
      phone: "+919000000333",
      pickup: { latitude: 17.43, longitude: 78.4 },
      destinationHospital: "Demo Hospital",
      priority: "critical",
    },
  });
  const booking = await response.json();
  try {
    const card = page.getByTestId("booking-row").filter({ hasText: patient });
    await expect(card).toHaveCount(0);
    allowConnections = true;
    await expect(page.getByText("Live updates", { exact: true })).toBeVisible({
      timeout: 10000,
    });
    await expect(card).toBeVisible({ timeout: 3000 });
  } finally {
    await request.patch(`/api/bookings/${booking.id}/status`, {
      data: { status: "cancelled" },
    });
  }
});

test("fleet view is usable and the page has no horizontal overflow", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Ambulance fleet", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your ambulance fleet" }),
  ).toBeVisible();
  await expect(page.getByText("TS 09 UA 2101", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("REST endpoints reject invalid input, invalid transitions and unauthorized queue access", async ({
  request,
}) => {
  expect((await request.get("/api/health")).status()).toBe(200);
  expect(
    (await request.post("/bookings", { data: { patientName: "" } })).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/bookings", {
        data: "{",
        headers: { "Content-Type": "application/json" },
      })
    ).status(),
  ).toBe(400);
  expect((await request.get("/api/bookings?page=0")).status()).toBe(400);
  expect((await request.get("/api/bookings/not-a-uuid")).status()).toBe(400);
  expect(
    (
      await request.get("/api/bookings/90000000-0000-4000-8000-000000000001")
    ).status(),
  ).toBe(404);
  const unauthorized = await request.get("/api/internal/notifications", {
    headers: { Authorization: "Bearer wrong" },
  });
  // Docker disables this endpoint unless CRON_SECRET is explicitly configured.
  expect([401, 503]).toContain(unauthorized.status());
  expect((await request.get("/ambulances")).status()).toBe(200);
  const created = await request.post("/api/bookings", {
    data: {
      patientName: "API Demo",
      phone: "+919000000444",
      pickup: { latitude: 17.43, longitude: 78.4 },
      destinationHospital: "Demo Hospital",
      priority: "normal",
    },
  });
  const booking = await created.json();
  expect(
    (
      await request.patch(`/api/bookings/${booking.id}/status`, {
        data: { status: "completed" },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.patch(`/api/bookings/${booking.id}/status`, {
        data: { status: "assigned" },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.patch(`/api/bookings/${booking.id}/status`, {
        data: { status: "cancelled" },
      })
    ).status(),
  ).toBe(200);
});

test("API reference renders and bonus endpoints follow the published contract", async ({
  page,
  request,
}) => {
  await page.goto("/docs");
  await expect(
    page.getByRole("heading", {
      name: "RapidDispatch API reference",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "Create a booking", exact: true })
      .first(),
  ).toBeVisible();
  const spec = await request.get("/api/openapi");
  expect(spec.ok()).toBe(true);
  expect((await spec.json()).paths).toHaveProperty("/reports/daily");
  const report = await request.get("/api/reports/daily?date=2026-12-12");
  expect(report.ok()).toBe(true);
  expect(await report.json()).toMatchObject({
    date: "2026-12-12",
    timezone: "Asia/Kolkata",
  });
  expect(
    (await request.get("/api/reports/daily?date=2026-02-30")).status(),
  ).toBe(400);
  const failure = await request.get("/api/bookings/not-a-uuid");
  expect((await failure.json()).requestId).toBe(
    failure.headers()["x-request-id"],
  );
  // The example URL switches from its SSR placeholder once the client is hydrated.
  await expect(
    page.locator("code").filter({ hasText: "curl -X GET" }).first(),
  ).toContainText(`${new URL(page.url()).origin}/api/bookings`);
  await page.getByRole("button", { name: "Try in Playground" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const playgroundResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/bookings" &&
      response.request().method() === "GET",
  );
  await page.locator('button[type="submit"]').click();
  expect((await playgroundResponse).status()).toBe(200);
});

test("query errors can be retried and failed refreshes retain the visible queue", async ({
  page,
}) => {
  let failReads = true;
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Temporary dispatch read failure" });
  await page.route("**/api/bookings?*", async (route) => {
    if (failReads) {
      await route.fulfill({
        status: 503,
        json: { error: "Temporary dispatch read failure" },
      });
    } else {
      await route.continue();
    }
  });
  await page.goto("/");
  await expect(alert).toContainText("Temporary dispatch read failure");
  await expect(
    page.getByRole("status", { name: "Loading bookings" }),
  ).toHaveCount(0);
  failReads = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByTestId("booking-row").first()).toBeVisible();
  await expect(alert).toHaveCount(0);
  failReads = true;
  await page
    .getByRole("button", { name: "Refresh bookings", exact: true })
    .click();
  await expect(alert).toContainText("Temporary dispatch read failure");
  await expect(page.getByTestId("booking-row").first()).toBeVisible();
  failReads = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(alert).toHaveCount(0);
});

test("server validation errors retain form input without retrying creation", async ({
  page,
}) => {
  let submissions = 0;
  await page.route("**/api/bookings", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    submissions++;
    await route.fulfill({
      status: 400,
      json: {
        error: "Please check the phone number.",
        details: [
          { field: "phone", message: "Phone number rejected by server" },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "New booking", exact: true }).click();
  await page
    .getByLabel("Patient name", { exact: true })
    .fill("Validation Demo");
  await page.getByLabel("Phone number", { exact: true }).fill("+919000000999");
  await page.getByLabel("Area", { exact: true }).click();
  await page
    .getByRole("option", { name: "Jubilee Hills", exact: true })
    .click();
  await page
    .getByLabel("Destination hospital", { exact: true })
    .fill("Demo Hospital");
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Please check the phone number.",
  );
  await expect(
    page.getByText("Phone number rejected by server", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Patient name", { exact: true })).toHaveValue(
    "Validation Demo",
  );
  await expect(
    page.getByLabel("Phone number", { exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("button", { name: "Create booking", exact: true }),
  ).toBeEnabled();
  expect(submissions).toBe(1);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});
