import { QRCodeSVG } from "qrcode.react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { type DisplayPlayer, type DisplayRoom, otherScores, winners } from "../../shared/scoreboard";
import { Avatar } from "../components/Avatar";
import { Die } from "../components/Die";
import { Button } from "../components/dads/Button";
import { Confetti, useCelebration } from "./Confetti";
import { useDisplayRoom } from "./useRoom";
import "./display.css";

function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let disposed = false;
    async function acquire() {
      if (document.hidden || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed || document.hidden) await next.release();
        else lock = next;
      } catch {
        // 省電力モードなどで拒否された場合も表示は続ける。
      }
    }
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release();
    };
  }, [active]);
}

function Progress({ room, url, qr }: { room: DisplayRoom; url: string; qr: boolean }) {
  const waiting = room.players.filter((p) => !p.ready);
  const total = room.players.length;
  const count = total - waiting.length;
  const message =
    waiting.length === 0
      ? room.live
        ? "ゲーム終了を待っています"
        : "発表を待っています"
      : waiting.length === 1
        ? `${waiting[0].displayName} の入力待ち`
        : `あと${waiting.length}人`;
  return (
    <section className="display-progress">
      {total > 0 && (
        <div className="w-full min-w-0">
          <h2>{room.live ? "保存済み · 途中経過" : "入力済み"}</h2>
          <p className="display-count">
            <strong>{count}</strong> / {total} 人
          </p>
          <div className="display-meter">
            <div className="h-full bg-action" style={{ width: `${(count / total) * 100}%` }} />
          </div>
          <p aria-live="polite">{message}</p>
        </div>
      )}
      {qr && (
        <aside>
          <QRCodeSVG value={url} size={256} title="参加用QRコード" />
          <div>
            スマホでこの卓に参加
            <br />
            <small className="text-muted">Discordログインが必要です</small>
          </div>
        </aside>
      )}
      {!total && !qr && <h2>スマホでこの卓に参加</h2>}
    </section>
  );
}

function Points({ player }: { player: DisplayPlayer }) {
  if (!player.ready) return <span className="text-muted">未入力</span>;
  if (player.points === null) return <span className="text-success">✓ 確定</span>;
  const score = String(player.points / 100);
  return (
    <b className={score.length > 7 ? "long-score" : ""}>
      {score}
      <small> 点</small>
    </b>
  );
}

type Seat = DisplayPlayer & { key: string };

function Podium({ players, total }: { players: Seat[]; total: number }) {
  return (
    <section className="display-winners">
      <h2>🎉 おめでとう！</h2>
      <div className="display-champions" data-count={players.length} data-total={total}>
        {players.map((p) => (
          <div key={p.key}>
            <Avatar person={p} />
            <p>{p.displayName}</p>
            <Points player={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Toolbar({
  page,
  pages,
  move,
  paused,
  pause,
  qr,
  toggleQr,
}: {
  page: number;
  pages: number;
  move: (step: number) => void;
  paused: boolean;
  pause: () => void;
  qr: boolean;
  toggleQr?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [error, setError] = useState(false);
  useEffect(() => {
    let timer: number;
    function show() {
      setVisible(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), 5000);
    }
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("pointermove", show);
    window.addEventListener("pointerdown", show);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("pointermove", show);
      window.removeEventListener("pointerdown", show);
    };
  }, []);
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setError(false);
    } catch {
      setError(true);
    }
  }
  return (
    <section aria-label="観戦画面の操作" className="display-toolbar" data-visible={visible}>
      {pages > 1 && (
        <>
          <Button variant="outline" onClick={() => move(-1)}>
            前へ
          </Button>
          <span>
            {page + 1} / {pages}
          </span>
          <Button variant="outline" onClick={() => move(1)}>
            次へ
          </Button>
          <Button variant="outline" onClick={pause}>
            {paused ? "自動送りを再開" : "自動送りを停止"}
          </Button>
        </>
      )}
      {toggleQr && (
        <Button variant="outline" onClick={toggleQr}>
          {qr ? "QRを隠す" : "QRを表示"}
        </Button>
      )}
      {document.fullscreenEnabled && (
        <Button variant="solid-fill" onClick={fullscreen}>
          {full ? "全画面を解除" : "全画面"}
        </Button>
      )}
      {error && <span role="alert">全画面を切り替えられませんでした</span>}
    </section>
  );
}

function usePageSize(count: number, version: number, qr: boolean) {
  const body = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState<{ version: number; qr: boolean; size: number }>();
  const perPage = limit?.version === version && limit.qr === qr ? limit.size : 6;
  useEffect(() => {
    const reset = () => setLimit(undefined);
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);

  // 折り返しやページ番号を含めて測り、同じ卓の更新まではページ送りでも上限を維持する。
  useLayoutEffect(() => {
    const screen = body.current?.closest("main");
    if (!screen || perPage <= 1 || count <= 1) return;
    const measure = () => {
      if (screen.offsetHeight > window.innerHeight) {
        setLimit({ version, qr, size: Math.min(count, perPage) - 1 });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(screen);
    return () => observer.disconnect();
  }, [perPage, count, version, qr]);
  return { body, perPage };
}

function Board({
  room,
  url,
  qr,
  toggleQr,
  paused,
  pause,
}: {
  room: DisplayRoom;
  url: string;
  qr: boolean;
  toggleQr: () => void;
  paused: boolean;
  pause: () => void;
}) {
  const scores = {
    ...room,
    players: room.players.map((p, seat) => ({ ...p, key: `${seat}-${p.displayName}-${p.avatarUrl}` })),
  };
  const first = winners(scores);
  const list = room.endedAt ? otherScores(scores, first) : scores.players;
  const longTitle = room.title.length > 14 || room.roomName.length > 30;
  const { body, perPage } = usePageSize(list.length, room.version, qr);
  const perPodium = first.some((p) => p.displayName.length > 8 || String(p.points).length > 9)
    ? 1
    : list.length
      ? 4
      : 6;
  const pages = Math.max(1, Math.ceil(list.length / perPage), Math.ceil(first.length / perPodium));
  const [index, setIndex] = useState(0);
  const page = index % pages;

  useEffect(() => {
    if (paused || pages < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % pages), 8000);
    return () => clearInterval(timer);
  }, [paused, pages]);
  function slice(players: Seat[], size: number) {
    if (players.length <= size) return players;
    const start = (page % Math.ceil(players.length / size)) * size;
    return players.slice(start, start + size);
  }
  return (
    <>
      <header>
        <Die className="shrink-0 text-action" />
        <div className="min-w-0">
          <p className="text-action">
            {room.roomName}　/　第{room.gameRound}戦
          </p>
          <h1 className={longTitle ? "long-title" : ""}>{room.title}</h1>
        </div>
        <div className="display-rules">
          <span>{room.low ? "低い" : "高い"}方が勝ち</span>
          <span className="rounded-lg bg-tint px-3 py-2 text-action">
            {room.live ? "常時公開" : "最後に公開"}
            {room.endedAt && " · 発表済み"}
          </span>
        </div>
      </header>
      <div className="display-body" ref={body}>
        {room.endedAt ? (
          <Podium players={slice(first, perPodium)} total={first.length} />
        ) : (
          <Progress room={room} url={url} qr={qr} />
        )}
        {list.length > 0 && (
          <ul>
            {slice(list, perPage).map((p) => (
              <li key={p.key}>
                <Avatar person={p} />
                <span className="flex-1 min-w-0">{p.displayName}</span>
                <Points player={p} />
              </li>
            ))}
          </ul>
        )}
        {!room.players.length && <p className="flex-1 self-center text-center text-muted">参加者を待っています</p>}
      </div>
      {pages > 1 && (
        <p className="display-pagination">
          {page + 1} / {pages}
          {paused && "　自動送り停止中"}
        </p>
      )}
      <Toolbar
        page={page}
        pages={pages}
        move={(step) => setIndex((page + step + pages) % pages)}
        paused={paused}
        pause={pause}
        qr={qr}
        toggleQr={room.endedAt ? undefined : toggleQr}
      />
    </>
  );
}

function Display({ id }: { id: string }) {
  const { room, status, offline, lastUpdate } = useDisplayRoom(id);
  useScreenAwake(Boolean(room));
  const celebrate = useCelebration(room);
  const [qr, setQr] = useState(true);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const url = `${location.origin}/score/rooms/${encodeURIComponent(id)}`;
  if (status || !room)
    return (
      <main className="grid min-h-dvh place-content-center gap-5 text-center text-2xl">
        {status === 404
          ? "この卓は終了しました"
          : status === 403
            ? "閲覧権限がありません"
            : status === 401
              ? "ログインの有効期限が切れました"
              : offline
                ? "再接続中…"
                : "読み込み中…"}
        {status === 401 && (
          <a className="text-link" href={`${url}/display`}>
            再ログインする
          </a>
        )}
      </main>
    );
  return (
    <main className="spectator">
      <Board
        key={`${room.matchId}:${room.endedAt}`}
        room={room}
        url={url}
        qr={qr}
        toggleQr={() => setQr(!qr)}
        paused={paused}
        pause={() => setPaused(!paused)}
      />
      {celebrate && <Confetti />}
      {offline && (
        <p role="alert" className="fixed top-2 left-1/2 -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-white">
          再接続中・最終更新 {lastUpdate?.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
    </main>
  );
}

export function DisplayPage() {
  const { id = "" } = useParams();
  return <Display key={id} id={id} />;
}
