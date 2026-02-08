import { useEffect, useRef, useCallback } from "react";

export function useGameWebSocket(
  gameId: string | null,
  token: string | null,
  onUpdate: () => void
) {
  const wsRef = useRef<WebSocket | null>(null);

  const connect = useCallback(() => {
    if (!gameId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", gameId, token }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "gameUpdate") {
          onUpdate();
        }
      } catch {}
    };

    ws.onclose = () => {
      setTimeout(() => {
        if (wsRef.current === ws) {
          connect();
        }
      }, 2000);
    };

    return ws;
  }, [gameId, token, onUpdate]);

  useEffect(() => {
    const ws = connect();
    return () => {
      if (ws) {
        wsRef.current = null;
        ws.close();
      }
    };
  }, [connect]);
}
