import { DurableObject } from "cloudflare:workers";

// 接続は読み取り専用。認証を経たAPIで再取得させ、個人別の得点は配信しない。
export class ScoreEvents extends DurableObject {
  async fetch(request: Request) {
    if (request.method === "POST") {
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send("changed");
        } catch {
          /* 切断済み */
        }
      }
      return new Response(null, { status: 204 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "read only");
  }
  webSocketClose(socket: WebSocket) {
    socket.close();
  }
}
