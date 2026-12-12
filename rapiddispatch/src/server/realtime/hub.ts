import { Client } from "pg";
import { WebSocket } from "ws";

/** Each instance listens to PostgreSQL; invalidations reach every connected dispatcher. */
export class DispatchHub {
  private sockets = new Map<WebSocket, boolean>();
  private listener: { client: Client; ready: Promise<void> } | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly connectionString: string) {}

  attach(socket: WebSocket): void {
    this.sockets.set(socket, true);
    socket.on("pong", () => this.sockets.set(socket, true));
    socket.on("message", () => socket.close(1008, "Read-only channel"));
    socket.on("error", () => socket.terminate());
    socket.once("close", () => {
      this.sockets.delete(socket);
      if (!this.sockets.size) this.stop();
    });
    if (!this.listener) this.start();
    // Establish LISTEN before ready: the browser then fetches a complete snapshot.
    void this.listener!.ready.then(() =>
      this.send(socket, '{"type":"ready"}'),
    ).catch(() => undefined);
  }

  private start(): void {
    const client = new Client({
      connectionString: this.connectionString,
      connectionTimeoutMillis: 5000,
      keepAlive: true,
      application_name: "rapiddispatch-realtime",
    });
    const fail = () => {
      if (this.listener?.client !== client) return;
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
      console.error("Realtime database listener failed", error);
      fail();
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
