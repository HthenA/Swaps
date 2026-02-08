import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";

interface GameConnection {
  ws: WebSocket;
  gameId: string;
  playerToken: string | null;
}

const connections: GameConnection[] = [];

export function setupWebSocket(httpServer: Server): void {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws) => {
    let conn: GameConnection | null = null;

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === "join" && msg.gameId) {
          conn = { ws, gameId: msg.gameId, playerToken: msg.token || null };
          connections.push(conn);
        }
      } catch {}
    });

    ws.on("close", () => {
      if (conn) {
        const idx = connections.indexOf(conn);
        if (idx >= 0) connections.splice(idx, 1);
      }
    });
  });
}

export function broadcastGameUpdate(gameId: string, data: any): void {
  const conns = connections.filter(c => c.gameId === gameId);
  const msg = JSON.stringify({ type: "gameUpdate", ...data });
  conns.forEach(c => {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  });
}
