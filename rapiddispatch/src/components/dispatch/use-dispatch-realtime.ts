"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { subscribeToDispatch, type ConnectionState } from "@/lib/realtime";

export function useDispatchRealtime(
  refresh: () => Promise<unknown>,
): ConnectionState {
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const invalidate = useEffectEvent(() => {
    void refresh();
  });
  useEffect(() => {
    const url =
      process.env.NEXT_PUBLIC_REALTIME_URL ||
      `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/realtime`;
    return subscribeToDispatch(url, invalidate, setConnection);
  }, []);
  return connection;
}
