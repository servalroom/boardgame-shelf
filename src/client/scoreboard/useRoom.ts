import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { Action, Room } from "../../shared/scoreboard";
import { errorMessage, request } from "../api";
import { api } from "./Home";

export function useRoom(id: string) {
  const path = `${api}/rooms/${encodeURIComponent(id)}`;
  const navigate = useNavigate();
  const [room, setRoom] = useState<Room>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [gone, setGone] = useState(false);
  const update = useCallback((next: Room) => {
    setRoom((prev) => (prev && prev.version >= next.version ? prev : next));
  }, []);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(path);
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      if (res.status === 404) {
        setGone(true);
        return;
      }
      if (!res.ok) throw Error();
      update(await res.json());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [path, update]);

  useEffect(() => {
    if (gone) return;
    let stopped = false;
    let socket: WebSocket;
    let timer: number;
    function connect() {
      const url = new URL(`${path}/events`, location.origin);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.onopen = refresh;
      socket.onmessage = refresh;
      socket.onclose = () => {
        if (!stopped) timer = window.setTimeout(connect, 5000);
      };
    }
    refresh();
    connect();
    // スリープ中や通知障害で失った更新も取得する。
    const poll = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      stopped = true;
      socket.close();
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh, gone, path]);

  async function act(action: Action) {
    if (!room || busy) return false;
    setBusy(true);
    setError("");
    try {
      const next = await request<Room | undefined>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...action, version: room.version, matchId: room.matchId }),
      });
      if (next) update(next);
      else navigate("/score", { replace: true });
      return true;
    } catch (e) {
      setError(errorMessage(e, "操作できませんでした"));
      await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { room, busy, act, gone, error: offline ? "通信できません。再接続しています…" : error };
}
