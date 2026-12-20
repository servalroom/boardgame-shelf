import { type ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { defaultRoomName, type GameSettings, type RoomSummary, type Summary } from "../../shared/scoreboard";
import type { Game } from "../../shared/types";
import { errorMessage, request } from "../api";
import { playersLabel } from "../game-format";
export const api = "/api/score";
export const primary =
  "inline-flex justify-center items-center rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-600";
export const secondary =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50";
export const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
export const input =
  "min-w-0 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:outline-indigo-600";

export function Frame({
  children,
  nav = <Link to="/score">← スコアボードに戻る</Link>,
}: {
  children: ReactNode;
  nav?: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-6 pb-16 text-slate-900">
      <nav className="flex items-center justify-between text-sm font-medium text-indigo-700">{nav}</nav>
      {children}
    </main>
  );
}

export function useData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError("");
    request<T>(path, { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e, "取得できませんでした"));
      });
    return () => controller.abort();
  }, [path]);
  return { data, error };
}

export function dateLabel(seconds: number) {
  return new Date(seconds * 1000).toLocaleString("ja-JP", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function roomLabel(item: Pick<Summary, "roomName" | "endedAt" | "owner">) {
  return (
    item.roomName ??
    (item.endedAt ? defaultRoomName(new Date(item.endedAt * 1000)) : `${item.owner.displayName} 主催のルーム`)
  );
}

function HistoryList({ items }: { items: Summary[] }) {
  const location = useLocation();
  useEffect(() => {
    const saved = sessionStorage.getItem("score-history");
    if (saved?.startsWith(`${location.key}:`)) window.scrollTo(0, Number(saved.split(":")[1]));
  }, [location.key]);
  if (!items.length) return <p className={`${card} text-sm text-slate-500`}>対戦結果はありません</p>;
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {items.map((item) => (
        <li key={item.matchId}>
          <Link
            className="flex items-center justify-between gap-3 p-4 hover:bg-indigo-50"
            state={{ from: "history", search: location.search }}
            onClick={() => {
              sessionStorage.setItem("score-history", `${location.key}:${window.scrollY}`);
            }}
            to={`/score/results/${item.matchId}`}
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-indigo-700 wrap-anywhere">{roomLabel(item)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {item.endedAt ? dateLabel(item.endedAt) : `${item.owner.displayName} 主催`} · 第
                {item.gameRound ?? item.round}戦 · {item.count}人
              </div>
              <div className="mt-1 font-semibold wrap-anywhere">{item.title}</div>
            </div>
            <span className="shrink-0 text-sm font-medium text-indigo-700">
              {item.myPoints === null ? "結果" : `自分 ${item.myPoints / 100}点`} ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
function RoomGroup({ room }: { room: RoomSummary }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-semibold wrap-anywhere">{roomLabel(room)}</h2>
          <p className="text-xs text-slate-500 wrap-anywhere">{room.owner.displayName} 主催</p>
        </div>
        <Link className="shrink-0 py-2 text-sm font-medium text-indigo-700" to={`/score/results?room=${room.roomId}`}>
          ルームの履歴 →
        </Link>
      </div>
      <Link
        className="flex items-center justify-between gap-3 p-4 hover:bg-indigo-50"
        to={`/score/rooms/${room.roomId}`}
      >
        <div className="min-w-0">
          <div className="mb-1 text-xs text-slate-500">
            <span className={room.endedAt ? "text-slate-600" : "font-semibold text-teal-700"}>
              {room.endedAt ? "発表済み" : "進行中"}
            </span>{" "}
            · 第{room.gameRound ?? room.round}戦 · {room.count}人
          </div>
          <p className="text-lg font-bold wrap-anywhere">{room.title}</p>
        </div>
        <span className="shrink-0 text-sm font-semibold text-indigo-700">ルームに入る ›</span>
      </Link>
      {room.recent.map((match) => (
        <Link
          key={match.matchId}
          className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-sm hover:bg-indigo-50"
          to={`/score/results/${match.matchId}`}
          state={{ from: "home" }}
        >
          <span className="min-w-0 wrap-anywhere">
            {match.title} <span className="text-slate-500">第{match.gameRound ?? match.round}戦</span>
          </span>
          <span className="shrink-0 text-indigo-700">結果を見る ›</span>
        </Link>
      ))}
    </section>
  );
}

export function ScoreHome() {
  const { data, error } = useData<RoomSummary[]>(`${api}/rooms`);
  return (
    <Frame
      nav={
        <>
          <Link className={primary} to="/score/new">
            ＋ ルームを作る
          </Link>
          <Link to="/score/results">全員の対戦履歴 →</Link>
        </>
      }
    >
      <h1 className="text-xl font-bold">ルーム別の対戦</h1>
      {data ? (
        data.length ? (
          data.map((room) => <RoomGroup key={room.roomId} room={room} />)
        ) : (
          <p className={card}>現在ルームはありません</p>
        )
      ) : (
        <p>{error || "読み込み中…"}</p>
      )}
      <p className="text-sm text-slate-500">
        ルームは最終操作から24時間で終了します。発表した結果は対戦履歴に残ります。
      </p>
    </Frame>
  );
}

export function History() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const game = params.get("game"),
    room = params.get("room");
  const page = Number(params.get("page") || 0);
  const { data, error } = useData<{ items: Summary[]; more: boolean }>(`${api}/results?${params}`);
  function change(nextPage: number, q = params.get("q")) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    if (q) next.set("q", q);
    else next.delete("q");
    setParams(next, { replace: true, state });
    window.scrollTo(0, 0);
  }
  return (
    <Frame
      nav={
        state?.from === "room" && room ? (
          <Link to={`/score/rooms/${encodeURIComponent(room)}`}>← ルームに戻る</Link>
        ) : state?.from === "game" && game ? (
          <Link to={`/games/${encodeURIComponent(game)}`}>← ゲーム詳細に戻る</Link>
        ) : undefined
      }
    >
      <h1 className="text-2xl font-bold">{game ? "このゲームの" : room ? "このルームの" : "全員の"}対戦履歴</h1>
      <form
        key={params.get("q")}
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          change(0, String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <input
          type="search"
          name="q"
          className={input}
          defaultValue={params.get("q") ?? ""}
          aria-label="タイトルで検索"
          placeholder="タイトルで検索"
        />
        <button type="submit" className={`${secondary} shrink-0`}>
          検索
        </button>
      </form>
      {data ? <HistoryList items={data.items} /> : <p>{error || "読み込み中…"}</p>}
      <div className="flex items-center justify-between">
        {(page > 0 || data?.more) && <span className="text-sm text-slate-500">{page + 1}ページ目</span>}
        {page > 0 && (
          <button type="button" className={secondary} onClick={() => change(page - 1)}>
            前へ
          </button>
        )}
        {data?.more && (
          <button type="button" className={`${secondary} ml-auto`} onClick={() => change(page + 1)}>
            次へ
          </button>
        )}
      </div>
    </Frame>
  );
}

function Choice({ label, name, choices }: { label: string; name: string; choices: string[] }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {choices.map((choice, i) => (
          <label
            key={choice}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm has-checked:border-indigo-600 has-checked:bg-indigo-50 has-checked:text-indigo-900"
          >
            <input type="radio" className="accent-indigo-600" name={name} defaultChecked={!i} value={i} />
            {choice}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function NewRoom() {
  const [params] = useSearchParams();
  const game = params.get("game");
  const navigate = useNavigate();
  return (
    <Frame nav={game ? <Link to={`/games/${encodeURIComponent(game)}`}>← ゲーム詳細に戻る</Link> : undefined}>
      <h1 className="text-2xl font-bold">ルームを作る</h1>
      <GameForm
        key={game}
        initial={game}
        onSubmit={async (settings, roomName) => {
          const result = await request<{ roomId: string }>(`${api}/rooms`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...settings, roomName }),
          });
          navigate(`/score/rooms/${result.roomId}`, { replace: true });
        }}
      />
    </Frame>
  );
}

export function GameForm({
  initial = null,
  onSubmit,
  onCancel,
}: {
  initial?: string | null;
  onSubmit: (settings: GameSettings, roomName?: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const { data, error: loadError } = useData<Game[]>("/api/games");
  const [selection, select] = useState<string | null>(initial);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const games = data?.filter((game) => game.status === "available");
  const selected = games?.find((game) => game.id === selection);
  const matches = games?.filter((game) =>
    `${game.title} ${game.ownerName}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const manual = selection === "";
  return (
    <form
      className={`${card} space-y-5`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || (!manual && !selected)) return;
        const form = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          await onSubmit(
            {
              gameId: selected?.id ?? null,
              title: selected?.title ?? String(form.get("title")).trim(),
              low: form.get("low") === "1",
              live: form.get("live") === "1",
            },
            form.get("roomName")?.toString().trim(),
          );
        } catch (e) {
          setError(errorMessage(e, "開始できませんでした"));
        } finally {
          setBusy(false);
        }
      }}
    >
      {manual || selected ? (
        <div>
          <div className="flex justify-between items-center gap-3">
            <span className="font-semibold wrap-anywhere">{selected?.title ?? "ゲーム名を手入力"}</span>
            <button className="shrink-0 text-sm text-indigo-700 py-2" type="button" onClick={() => select(null)}>
              選び直す
            </button>
          </div>
          {manual ? (
            <input
              aria-label="ゲーム名"
              name="title"
              required
              maxLength={100}
              className={input}
              placeholder="例：カタン"
            />
          ) : (
            <p className="text-sm text-slate-500">所有者　{selected?.ownerName}</p>
          )}
        </div>
      ) : (
        <section>
          <h2 className="mb-3 font-bold">ゲーム一覧から選ぶ</h2>
          <input
            type="search"
            aria-label="ゲーム一覧を検索"
            className={input}
            placeholder="ゲーム名・所有者で検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {loadError || !matches ? (
            <p>{loadError || "読み込み中…"}</p>
          ) : (
            <>
              {selection && <p>選択されたゲームは一覧にありません。</p>}
              <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {matches.map((game) => (
                  <li key={game.id}>
                    <button
                      type="button"
                      className="w-full text-left flex items-center gap-3 p-2 hover:bg-indigo-50"
                      onClick={() => select(game.id)}
                    >
                      {game.thumbnailUrl ? (
                        <img
                          className="size-12 rounded-lg object-cover"
                          loading="lazy"
                          alt=""
                          src={game.thumbnailUrl}
                        />
                      ) : (
                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-indigo-50" aria-hidden>
                          🎲
                        </span>
                      )}
                      <span className="min-w-0 wrap-anywhere">
                        <b>{game.title}</b>
                        <span className="block text-sm text-slate-500">
                          {playersLabel(game)} · {game.ownerName}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!matches.length && <p className="py-3 text-sm">該当するゲームがありません</p>}
            </>
          )}
          <button type="button" className="mt-3 text-sm text-indigo-700 py-2" onClick={() => select("")}>
            ＋ ゲーム名を手入力
          </button>
        </section>
      )}
      {!onCancel && (
        <label className="block text-sm font-semibold">
          ルーム名
          <input
            name="roomName"
            required
            maxLength={100}
            defaultValue={defaultRoomName()}
            className={`${input} mt-2 font-normal`}
          />
        </label>
      )}
      {(manual || selected) && (
        <>
          <Choice label="勝利条件" name="low" choices={["高い方が勝ち", "低い方が勝ち"]} />
          <Choice label="得点の公開" name="live" choices={["最後に公開", "常時公開"]} />
          <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
            <li>
              <b>最後に公開</b>では、発表まで自分の得点だけが見えます。
            </li>
            <li>
              <b>常時公開</b>では、保存した得点がすぐ全員に見えます。
            </li>
            <li>どちらも発表後は全メンバーが対戦履歴で結果を見られます。</li>
          </ul>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy} className={`${primary} w-full`}>
            {onCancel ? "このゲームを開始" : "作成して招待する"}
          </button>
        </>
      )}
      {onCancel && (
        <button type="button" className={`${secondary} w-full`} disabled={busy} onClick={onCancel}>
          キャンセル
        </button>
      )}
    </form>
  );
}
