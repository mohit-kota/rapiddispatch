import { logger } from "@/server/observability/logger";
import { EventEmitter } from "node:events";
import { Client } from "pg";
import { WebSocket } from "ws";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DispatchHub } from "@/server/realtime/hub";

vi.mock("pg", () => ({ Client: vi.fn() }));
const listener = Object.assign(new EventEmitter(), {
  connect: vi.fn().mockResolvedValue(undefined),
  query: vi.fn().mockResolvedValue(undefined),
  end: vi.fn().mockResolvedValue(undefined),
});
class Socket extends EventEmitter {
  readyState = WebSocket.OPEN;
  bufferedAmount = 0;
  send = vi.fn((_message: string, callback: (error?: Error) => void) =>
    callback(),
  );
  ping = vi.fn();
  close = vi.fn(() => this.emit("close"));
  terminate = vi.fn(() => this.emit("close"));
}
function attach(hub: DispatchHub, socket = new Socket()) {
  hub.attach(socket as unknown as WebSocket);
  return socket;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  listener.removeAllListeners();
  vi.mocked(Client).mockImplementation(function () {
    return listener as unknown as Client;
  });
});
afterEach(() => vi.useRealTimers());

it("shares one LISTEN session, sends ready after subscription, and closes the last connection", async () => {
  let subscribed!: () => void;
  listener.query.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      subscribed = resolve;
    }),
  );
  const hub = new DispatchHub("postgresql://test");
  const first = attach(hub);
  const second = attach(hub);
  await vi.advanceTimersByTimeAsync(0);
  expect(listener.connect).toHaveBeenCalledTimes(1);
  expect(first.send).not.toHaveBeenCalled();
  subscribed();
  await vi.advanceTimersByTimeAsync(0);
  expect(first.send).toHaveBeenCalledWith(
    '{"type":"ready"}',
    expect.any(Function),
  );
  expect(second.send).toHaveBeenCalledTimes(1);
  listener.emit("notification", { channel: "unrelated" });
  expect(first.send).toHaveBeenCalledTimes(1);
  listener.emit("notification", {
    channel: "dispatch_changes",
    payload: "untrusted",
  });
  expect(first.send).toHaveBeenLastCalledWith(
    '{"type":"dispatch.changed"}',
    expect.any(Function),
  );
  first.close();
  expect(listener.end).not.toHaveBeenCalled();
  second.close();
  expect(listener.end).toHaveBeenCalledTimes(1);
});

it("heartbeats responsive sockets and removes unresponsive ones", async () => {
  const hub = new DispatchHub("postgresql://test");
  const socket = attach(hub);
  await vi.advanceTimersByTimeAsync(25000);
  expect(socket.ping).toHaveBeenCalledTimes(1);
  socket.emit("pong");
  await vi.advanceTimersByTimeAsync(25000);
  expect(socket.terminate).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(25000);
  expect(socket.terminate).toHaveBeenCalledOnce();
  expect(listener.end).toHaveBeenCalledOnce();
});

it("terminates a slow client instead of buffering unbounded data", async () => {
  const socket = new Socket();
  socket.bufferedAmount = 65537;
  attach(new DispatchHub("postgresql://test"), socket);
  await vi.advanceTimersByTimeAsync(0);
  expect(socket.send).not.toHaveBeenCalled();
  expect(socket.terminate).toHaveBeenCalledOnce();
});

it("disconnects on listener setup failure and allows a new subscription", async () => {
  const log = vi.spyOn(logger, "error").mockImplementation(() => undefined);
  listener.query.mockRejectedValueOnce(new Error("database unavailable"));
  const hub = new DispatchHub("postgresql://test");
  const socket = attach(hub);
  await vi.advanceTimersByTimeAsync(0);
  expect(socket.terminate).toHaveBeenCalledOnce();
  const replacement = attach(hub);
  await vi.advanceTimersByTimeAsync(0);
  expect(replacement.send).toHaveBeenCalledWith(
    '{"type":"ready"}',
    expect.any(Function),
  );
  replacement.close();
  log.mockRestore();
});
