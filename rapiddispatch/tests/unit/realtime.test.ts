import { describe, expect, it, vi } from "vitest";
import { isAllowedOrigin } from "@/server/realtime/origin";
vi.mock("@vercel/functions", () => ({ upgradeWebSocket: vi.fn() }));
vi.mock("@/server/realtime/hub", () => ({ getDispatchHub: vi.fn() }));
import { upgradeWebSocket } from "@vercel/functions";
import { getDispatchHub } from "@/server/realtime/hub";
import type { WebSocket } from "ws";
import { GET } from "@/app/api/realtime/route";

describe("socket trust boundary", () => {
  it.each([
    null,
    "null",
    "file://test",
    "https://evil.test",
    "https://dispatch.test.evil.test",
    "https://dispatch.test/",
  ])("rejects origin %s", (origin) => {
    expect(isAllowedOrigin(origin, ["https://dispatch.test"])).toBe(false);
  });
  it("accepts only configured exact origins", () => {
    expect(
      isAllowedOrigin("https://dispatch.test", ["https://dispatch.test"]),
    ).toBe(true);
  });
  it("returns 426 for a regular HTTP request", async () => {
    expect(
      (await GET(new Request("https://dispatch.test/api/realtime"))).status,
    ).toBe(426);
  });
  it("rejects cross-origin upgrades", async () => {
    expect(
      (
        await GET(
          new Request("https://dispatch.test/api/realtime", {
            headers: { upgrade: "websocket", origin: "https://evil.test" },
          }),
        )
      ).status,
    ).toBe(403);
  });
});

it("upgrades a same-origin connection with the shared hub and payload cap", async () => {
  const attach = vi.fn();
  vi.mocked(getDispatchHub).mockReturnValue({ attach } as unknown as ReturnType<
    typeof getDispatchHub
  >);
  const socket = {} as WebSocket;
  vi.mocked(upgradeWebSocket).mockImplementation(async (handler) => {
    await handler(socket);
    return new Response(null, { status: 204 });
  });
  const response = await GET(
    new Request("https://dispatch.test/api/realtime", {
      headers: { upgrade: "websocket", origin: "https://dispatch.test" },
    }),
  );
  expect(response.status).toBe(204);
  expect(attach).toHaveBeenCalledWith(socket);
  expect(upgradeWebSocket).toHaveBeenCalledWith(expect.any(Function), {
    maxPayload: 1024,
  });
});
