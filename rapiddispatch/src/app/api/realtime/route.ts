import { route } from "@/server/http";
import { upgradeWebSocket } from "@vercel/functions";
import { getDispatchHub } from "@/server/realtime/hub";
import { isAllowedOrigin } from "@/server/realtime/origin";

export const runtime = "nodejs";
export const maxDuration = 300;

export const GET = route(async (request: Request): Promise<Response> => {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket")
    return new Response("WebSocket upgrade required", { status: 426 });
  if (
    !isAllowedOrigin(request.headers.get("origin"), [
      new URL(request.url).origin,
    ])
  )
    return new Response("Forbidden origin", { status: 403 });
  const hub = getDispatchHub();
  return upgradeWebSocket((socket) => hub.attach(socket), {
    maxPayload: 1024,
  });
});
