import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { Action, DisplayRoom, Room } from "../../shared/scoreboard";
import { errorMessage, request } from "../api";
import { api } from "./Home";

function useRoomFeed<T extends Room | DisplayRoom>(id: string, display: boolean) {
  const path = `${api}/rooms/${encodeURIComponent(id)}`;
  const [room, setRoom] = useState<T>();
  const [offline, setOffline] = useState(false);
  const [status, setStatus] = useState(0);
  const [lastUpdate, setLastUpdate] = useState<Date>();
  // 取得の開始順は一時的な通信エラーの判定だけに使い、成功時は卓の版で比較する。
  const latest = useRef(0);
  const generation = useRef(0);
  const update = useCallback((next: T) => {
    setRoom((prev) => (prev && prev.version >= next.version ? prev : next));
  }, []);
  const refresh = useCallback(async () => {
    const requestId = ++latest.current;
    const active = generation.current;
    try {
      const res = await fetch(display ? `${path}/display` : path, { signal: AbortSignal.timeout?.(15000) });
      if (active !== generation.current) return;
      if (res.status === 401 && !display) {
        window.location.reload();
        return;
      }
      if ([401, 403, 404].includes(res.status)) {
        // 終了・認証失効後に、進行中の別のGETが画面を復元しないようにする。
        generation.current++;
        setStatus(res.status);
        setRoom(undefined);
        return;
      }
      if (!res.ok) throw Error();
      const next = await res.json();
      if (active !== generation.current) return;
      update(next);
      if (display) setLastUpdate(new Date());
      setOffline(false);
    } catch {
      if (active === generation.current && requestId === latest.current) setOffline(true);
    }
  }, [path, display, update]);

  useEffect(() => {
    if (status) return;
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
    const visible = () => {
      if (!document.hidden) refresh();
    };
    const poll = window.setInterval(visible, 30000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      stopped = true;
      socket.onopen = socket.onmessage = null;
      socket.close();
      generation.current++;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", refresh);
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh, status, path]);

  return { path, room, update, refresh, offline, status, lastUpdate };
}

export function useDisplayRoom(id: string) {
  return useRoomFeed<DisplayRoom>(id, true);
}

export function useRoom(id: string) {
  const { path, room, update, refresh, offline, status } = useRoomFeed<Room>(id, false);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gone = status === 404;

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
  return {
    room,
    busy,
    act,
    gone,
    error: status === 403 ? "閲覧権限がありません" : offline ? "通信できません。再接続しています…" : error,
  };
}
