import { DurableObject } from "cloudflare:workers";

import type { Bindings } from "../env";
import { currentMatch, ended, gone, readRoom } from "./room";

// 接続は読み取り専用。認証を経たAPIで再取得させ、個人別の得点は配信しない。
export class ScoreEvents extends DurableObject<Bindings> {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const params = url.searchParams;
    if (url.pathname === "/venue") {
      if (request.method === "GET") return this.openSocket(["venue"]);
      // 送信元での権限確認からここまでに、発表や再戦、卓の終了があり得る。
      const roomId = params.get("roomId");
      const matchId = params.get("matchId");
      const room = roomId ? await readRoom(this.env.DB, roomId) : null;
      if (!room) return Response.json(gone, { status: 404 });
      if (room.matchId !== matchId || room.endedAt !== null) return Response.json(ended, { status: 409 });
      const message = JSON.stringify({ roomId, matchId });
      let sent = false;
      for (const socket of this.ctx.getWebSockets("venue")) {
        if (socket.readyState !== WebSocket.OPEN) continue;
        try {
          socket.send(message);
          sent = true;
        } catch {
          /* 切断中の画面は除く */
        }
      }
      return Response.json({ sent });
    }
    const matchId = params.get("matchId");
    if (request.method === "POST") {
      for (const socket of this.ctx.getWebSockets()) {
        // タグなしの既存画面は卓全体を購読し、再戦にも追従する。
        const [subscription] = this.ctx.getTags(socket);
        if (subscription && subscription !== matchId) continue;
        try {
          socket.send("changed");
          if (subscription && params.has("end")) socket.close(1000, "ended");
        } catch {
          /* 切断済み */
        }
      }
      return new Response(null, { status: 204 });
    }
    if (!matchId) return this.openSocket([]);
    const roomId = params.get("roomId");
    if (!roomId) return Response.json(ended, { status: 410 });
    // 発表・削除の通知が対戦の確認と購読開始の間をすり抜けないようにする。
    return this.ctx.blockConcurrencyWhile(async () => {
      if (!(await currentMatch(this.env.DB, roomId, matchId))) return Response.json(ended, { status: 410 });
      return this.openSocket([matchId]);
    });
  }
  private openSocket(tags: string[]) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, tags);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "read only");
  }
  webSocketClose(socket: WebSocket) {
    socket.close();
  }
}
