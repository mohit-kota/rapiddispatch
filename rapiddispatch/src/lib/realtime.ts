export type ConnectionState = "connecting" | "connected" | "reconnecting";

/** Subscribe to invalidations, refreshing again after every successful reconnect. */
export function subscribeToDispatch(
  url: string,
  refresh: () => void,
  onState: (state: ConnectionState) => void,
): () => void {
  let socket: WebSocket | undefined;
  let stopped = false;
  let attempt = 0;
  let reconnect: ReturnType<typeof setTimeout> | undefined;
  let update: ReturnType<typeof setTimeout> | undefined;
  let handshake: ReturnType<typeof setTimeout> | undefined;
  const invalidate = () => {
    if (update) return;
    update = setTimeout(() => {
      update = undefined;
      refresh();
    }, 100);
  };
  const connect = () => {
    if (stopped) return;
    let retired = false;
    const retry = () => {
      if (stopped || retired) return;
      retired = true;
      clearTimeout(handshake);
      onState("reconnecting");
      reconnect = setTimeout(
        connect,
        Math.min(500 * 2 ** Math.min(attempt++, 5), 15000) +
          Math.random() * 250,
      );
    };
    try {
      socket = new WebSocket(url);
    } catch {
      retry();
      return;
    }
    const current = socket;
    const watch = (timeout: number) => {
      clearTimeout(handshake);
      handshake = setTimeout(() => {
        retry();
        current.close();
      }, timeout);
    };
    watch(10000);
    current.onmessage = (event) => {
      if (stopped || retired) return;
      let message: { type?: string };
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message?.type === "ready") {
        watch(60000);
        attempt = 0;
        onState("connected");
        invalidate();
      } else if (message?.type === "dispatch.changed") {
        watch(60000);
        invalidate();
      } else if (message?.type === "heartbeat") watch(60000);
    };
    current.onerror = () => {
      retry();
      current.close();
    };
    current.onclose = () => {
      if (!stopped) retry();
    };
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(reconnect);
    clearTimeout(update);
    clearTimeout(handshake);
    socket?.close();
  };
}
