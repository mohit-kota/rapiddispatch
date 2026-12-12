import { act, renderHook } from "@testing-library/react";
import { useDispatchRealtime } from "@/components/dispatch/use-dispatch-realtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscribeToDispatch } from "@/lib/realtime";

class Socket {
  static instances: Socket[] = [];
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  onclose?: () => void;
  close = vi.fn(() => this.onclose?.());
  constructor(public url: string) {
    Socket.instances.push(this);
  }
  receive(type: string) {
    this.onmessage?.({ data: JSON.stringify({ type }) });
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0);
  Socket.instances = [];
  vi.stubGlobal("WebSocket", Socket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("dispatch socket subscription", () => {
  it("refreshes after ready and coalesces change bursts without periodic polling", () => {
    const refresh = vi.fn();
    const state = vi.fn();
    const stop = subscribeToDispatch("ws://test/api/realtime", refresh, state);
    const socket = Socket.instances[0];
    expect(refresh).not.toHaveBeenCalled();
    socket.receive("ready");
    vi.advanceTimersByTime(100);
    expect(state).toHaveBeenLastCalledWith("connected");
    expect(refresh).toHaveBeenCalledTimes(1);
    socket.receive("dispatch.changed");
    socket.receive("dispatch.changed");
    vi.advanceTimersByTime(100);
    expect(refresh).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60000);
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
  });
  it("reconnects with backoff and refreshes to recover changes missed offline", () => {
    const refresh = vi.fn();
    const state = vi.fn();
    const stop = subscribeToDispatch("ws://test", refresh, state);
    Socket.instances[0].close();
    expect(state).toHaveBeenLastCalledWith("reconnecting");
    vi.advanceTimersByTime(499);
    expect(Socket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(Socket.instances).toHaveLength(2);
    Socket.instances[1].close();
    vi.advanceTimersByTime(999);
    expect(Socket.instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(Socket.instances).toHaveLength(3);
    Socket.instances[2].receive("ready");
    vi.advanceTimersByTime(100);
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
    vi.advanceTimersByTime(60000);
    expect(Socket.instances).toHaveLength(3);
  });
  it("ignores malformed/unknown frames and cleans up pending refreshes", () => {
    const refresh = vi.fn();
    const stop = subscribeToDispatch("ws://test", refresh, vi.fn());
    Socket.instances[0].onmessage?.({ data: "not json" });
    Socket.instances[0].onmessage?.({ data: "null" });
    Socket.instances[0].receive("other");
    vi.advanceTimersByTime(100);
    expect(refresh).not.toHaveBeenCalled();
    Socket.instances[0].receive("dispatch.changed");
    stop();
    vi.advanceTimersByTime(60000);
    expect(refresh).not.toHaveBeenCalled();
    expect(Socket.instances).toHaveLength(1);
  });
  it("retries a failed constructor and an unresponsive handshake", () => {
    vi.stubGlobal(
      "WebSocket",
      vi.fn(function () {
        throw new Error("offline");
      }),
    );
    const state = vi.fn();
    const stop = subscribeToDispatch("ws://test", vi.fn(), state);
    expect(state).toHaveBeenLastCalledWith("reconnecting");
    vi.stubGlobal("WebSocket", Socket);
    vi.advanceTimersByTime(500);
    vi.advanceTimersByTime(10000);
    expect(Socket.instances[0].close).toHaveBeenCalled();
    stop();
  });
});

it("keeps one socket while refreshing the latest selected filters", () => {
  const initial = vi.fn().mockResolvedValue(undefined);
  const latest = vi.fn().mockResolvedValue(undefined);
  const { rerender, unmount } = renderHook(
    ({ refresh }) => useDispatchRealtime(refresh),
    { initialProps: { refresh: initial } },
  );
  act(() => {
    Socket.instances[0].receive("ready");
    vi.advanceTimersByTime(100);
  });
  expect(initial).toHaveBeenCalledTimes(1);
  rerender({ refresh: latest });
  act(() => {
    Socket.instances[0].receive("dispatch.changed");
    vi.advanceTimersByTime(100);
  });
  expect(latest).toHaveBeenCalledTimes(1);
  expect(Socket.instances).toHaveLength(1);
  unmount();
  expect(Socket.instances[0].close).toHaveBeenCalledOnce();
});

it("detects a silent connection after heartbeat frames stop", () => {
  const state = vi.fn();
  const stop = subscribeToDispatch("ws://test", vi.fn(), state);
  const socket = Socket.instances[0];
  socket.receive("ready");
  vi.advanceTimersByTime(30000);
  socket.receive("heartbeat");
  vi.advanceTimersByTime(30000);
  expect(socket.close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(30000);
  expect(socket.close).toHaveBeenCalledOnce();
  expect(state).toHaveBeenLastCalledWith("reconnecting");
  stop();
});

it("reconnects after silence even when the broken socket never emits close", () => {
  const stop = subscribeToDispatch("ws://test", vi.fn(), vi.fn());
  const socket = Socket.instances[0];
  socket.close.mockImplementation(() => undefined);
  socket.receive("ready");
  vi.advanceTimersByTime(60500);
  expect(Socket.instances).toHaveLength(2);
  // Late events from the retired connection must not interrupt the replacement.
  socket.onclose?.();
  socket.receive("ready");
  Socket.instances[1].receive("ready");
  vi.advanceTimersByTime(1000);
  expect(Socket.instances).toHaveLength(2);
  stop();
});
