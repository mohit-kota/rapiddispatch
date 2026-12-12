import "dotenv/config";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { getDispatchHub } from "../src/server/realtime/hub";
import { isAllowedOrigin } from "../src/server/realtime/origin";

// Plain next dev/standalone do not expose upgrades; Vercel uses /api/realtime instead.
const hub = getDispatchHub();
const port = Number(process.env.REALTIME_PORT ?? 3001);
const origins = (
  process.env.REALTIME_ALLOWED_ORIGINS ??
  "http://localhost:3000,http://127.0.0.1:3000"
).split(",");
const server = createServer((request, response) => {
  response.writeHead(request.url === "/health" ? 200 : 404);
  response.end();
});
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
server.on("upgrade", (request, socket, head) => {
  if (
    request.url !== "/api/realtime" ||
    !isAllowedOrigin(request.headers.origin ?? null, origins)
  ) {
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  sockets.handleUpgrade(request, socket, head, (ws) => hub.attach(ws));
});
server.listen(port, "0.0.0.0", () =>
  console.info(`Realtime listening on :${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const socket of sockets.clients) socket.terminate();
    sockets.close();
    server.close();
  });
}
