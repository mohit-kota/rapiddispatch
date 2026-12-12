import { randomUUID } from "node:crypto";
import { logger } from "../observability/logger";
import { withSpan } from "../observability/tracing";
import { Client } from "pg";
import { WebSocket } from "ws";

/** Each instance listens to PostgreSQL; invalidations reach every connected dispatcher. */
export class DispatchHub {
  private sockets = new Map<WebSocket, boolean>();
  private listener: { client: Client; ready: Promise<void> } | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly connectionString: string) {}

  attach(socket: WebSocket): void {
    const connectionId = randomUUID();
    const started = performance.now();
    let correlation: { traceId?: string; spanId?: string } = {};
    this.sockets.set(socket, true);
    socket.on("pong", () => this.sockets.set(socket, true));
    socket.on("message", () => socket.close(1008, "Read-only channel"));
    socket.on("error", () => socket.terminate());
    socket.once("close", (code: number) => {
      logger.info(
        {
          connectionId,
          ...correlation,
          code,
          durationMs: Math.round(performance.now() - started),
        },
        "realtime.disconnected",
      );
      this.sockets.delete(socket);
      if (!this.sockets.size) this.stop();
    });
    if (!this.listener) this.start();
    // Establish LISTEN before ready: the browser then fetches a complete snapshot.
    const ready = this.listener!.ready;
    void withSpan("realtime.subscribe", async (span) => {
      const { traceId, spanId } = span.spanContext();
      if (traceId !== "0".repeat(32)) correlation = { traceId, spanId };
      await ready;
      this.send(socket, '{"type":"ready"}');
      if (socket.readyState === WebSocket.OPEN)
        logger.info(
          { connectionId, clients: this.sockets.size },
          "realtime.subscribed",
        );
    }).catch(() => undefined);
  }

  private start(): void {
    const client = new Client({
      connectionString: this.connectionString,
      connectionTimeoutMillis: 5000,
      keepAlive: true,
      application_name: "rapiddispatch-realtime",
    });
    const fail = (err?: unknown) => {
      if (this.listener?.client !== client) return;
      logger.error(
        { err, clients: this.sockets.size },
        "realtime.listener_failed",
      );
      this.stop();
      for (const socket of this.sockets.keys()) socket.terminate();
    };
    client.on("error", fail);
    client.on("end", fail);
    client.on("notification", (event) => {
      if (event.channel !== "dispatch_changes") return;
      for (const socket of this.sockets.keys())
        this.send(socket, '{"type":"dispatch.changed"}');
    });
    const ready = client.connect().then(async () => {
      await client.query("LISTEN dispatch_changes");
    });
    this.listener = { client, ready };
    void ready.catch((error: unknown) => {
      fail(error);
    });
    this.heartbeat = setInterval(() => {
      for (const [socket, alive] of this.sockets) {
        if (!alive) socket.terminate();
        else {
          this.sockets.set(socket, false);
          socket.ping();
          this.send(socket, '{"type":"heartbeat"}');
        }
      }
    }, 25000);
    this.heartbeat.unref();
  }

  private send(socket: WebSocket, message: string): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 65536) socket.terminate();
    else
      socket.send(message, (error) => {
        if (error) socket.terminate();
      });
  }

  private stop(): void {
    const listener = this.listener;
    this.listener = null;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    void listener?.client.end().catch(() => undefined);
  }
}

const globalHub = globalThis as typeof globalThis & {
  dispatchHub?: DispatchHub;
};
export function getDispatchHub(): DispatchHub {
  const url = process.env.REALTIME_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url)
    throw new Error("REALTIME_DATABASE_URL or DATABASE_URL is required");
  return (globalHub.dispatchHub ??= new DispatchHub(url));
}
