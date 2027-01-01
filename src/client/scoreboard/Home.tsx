import { type ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import {
  canAdvance,
  defaultRoomName,
  type GameSettings,
  type RoomSummary,
  type Summary,
} from "../../shared/scoreboard";
import type { Game } from "../../shared/types";
import { ApiError, errorMessage, request } from "../api";
import { useAuth } from "../auth-context";
import { Button } from "../components/dads/Button";
import { Input } from "../components/dads/Input";
import { Radio } from "../components/dads/Radio";
import { Textarea } from "../components/dads/Textarea";
import { playersLabel } from "../game-format";
import { categoryLines } from "./score-calculator";
export const api = "/api/score";
export const card = "rounded-lg border border-line bg-white p-4 sm:p-6";

export function Frame({
  children,
  nav = <Link to="/score">← スコアボードに戻る</Link>,
}: {
  children: ReactNode;
  nav?: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-6 pb-16 text-ink">
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-action [&>a:not([data-variant])]:underline [&>a]:underline-offset-4 [&>button]:underline">
        {nav}
      </nav>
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
    timeZone: "Asia/Tokyo",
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
    (item.endedAt ? defaultRoomName(new Date(item.endedAt * 1000)) : `${item.owner.displayName} 主催の卓`)
  );
}

function HistoryList({ items }: { items: Summary[] }) {
  const location = useLocation();
  useEffect(() => {
    const saved = sessionStorage.getItem("score-history");
    if (saved?.startsWith(`${location.key}:`)) window.scrollTo(0, Number(saved.split(":")[1]));
  }, [location.key]);
  if (!items.length) return <p className={`${card} text-sm text-muted`}>対戦結果はありません</p>;
  const days = new Map<string, Map<string, Summary[]>>();
  for (const item of items) {
    const day = new Date(Number(item.endedAt) * 1000).toLocaleDateString("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
    });
    const tables = days.get(day) ?? new Map<string, Summary[]>();
    const group = tables.get(item.roomId) ?? [];
    group.push(item);
    tables.set(item.roomId, group);
    days.set(day, tables);
  }
  return (
    <>
      {Array.from(days, ([day, tables]) => (
        <section key={day} className="space-y-3">
          <h2 className="font-bold">{day}</h2>
          {Array.from(tables, ([id, rows]) => (
            <div key={id} className="rounded-lg border border-line bg-white">
              <h3 className="rounded-t-lg bg-surface px-4 py-3 text-sm font-bold wrap-anywhere">
                {roomLabel(rows[0])} · {rows[0].owner.displayName} 主催
              </h3>
              <ul className="divide-y divide-line">
                {rows.map((item) => (
                  <li key={item.matchId}>
                    <Link
                      className="flex items-center justify-between gap-3 p-4 hover:bg-tint"
                      state={{ from: "history", search: location.search }}
                      onClick={() => {
                        sessionStorage.setItem("score-history", `${location.key}:${window.scrollY}`);
                      }}
                      to={`/score/results/${item.matchId}`}
                    >
                      <div className="min-w-0">
                        {roomLabel(item) !== roomLabel(rows[0]) && (
                          <div className="text-sm text-muted wrap-anywhere">発表時の卓名　{roomLabel(item)}</div>
                        )}
                        <div className="mt-1 text-sm text-muted">
                          {new Date(Number(item.endedAt) * 1000).toLocaleTimeString("ja-JP", {
                            timeZone: "Asia/Tokyo",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          · 第{item.gameRound ?? item.round}戦 · {item.count}人
                        </div>
                        <div className="mt-1 font-bold wrap-anywhere">{item.title}</div>
                      </div>
                      <span className="shrink-0 text-sm font-medium text-action">
                        {item.myPoints === null ? "結果" : `自分 ${item.myPoints / 100}点`} ›
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
function RoomGroup({ room }: { room: RoomSummary }) {
  return (
    <section className="rounded-lg border border-line bg-white">
      <div className="flex items-center justify-between gap-2 rounded-t-lg border-b border-line bg-surface px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-bold wrap-anywhere">{roomLabel(room)}</h2>
          <p className="text-sm text-muted wrap-anywhere">{room.owner.displayName} 主催</p>
        </div>
        <Link className="text-link shrink-0 py-2 text-sm" to={`/score/results?room=${room.roomId}`}>
          卓の履歴 →
        </Link>
      </div>
      <Link className="flex items-center justify-between gap-3 p-4 hover:bg-tint" to={`/score/rooms/${room.roomId}`}>
        <div className="min-w-0">
          <div className="mb-1 text-sm text-muted">
            <span className={room.endedAt ? "text-muted" : "font-bold text-success"}>
              {room.endedAt ? "発表済み" : "進行中"}
            </span>{" "}
            · 第{room.gameRound ?? room.round}戦 · {room.count}人
          </div>
          <p className="text-lg font-bold wrap-anywhere">{room.title}</p>
          {room.count > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex -space-x-1">
                {room.players.slice(0, 6).map((p) => (
                  <span
                    key={p.id}
                    title={p.displayName}
                    className="grid size-7 place-items-center overflow-hidden rounded-full bg-tint-strong text-xs text-action ring-2 ring-white"
                  >
                    {p.avatarUrl ? (
                      <img alt={p.displayName} src={p.avatarUrl} className="size-7" />
                    ) : (
                      Array.from(p.displayName)[0]
                    )}
                  </span>
                ))}
              </div>
              {!room.endedAt && (
                <span className="text-sm text-muted">
                  入力済み {room.players.filter((p) => p.ready).length} / {room.count}人
                </span>
              )}
            </div>
          )}
        </div>
        <span className="shrink-0 text-sm font-bold text-action">卓に入る ›</span>
      </Link>
      {room.recent.map((match) => (
        <Link
          key={match.matchId}
          className="flex items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm hover:bg-tint"
          to={`/score/results/${match.matchId}`}
          state={{ from: "home" }}
        >
          <span className="min-w-0 wrap-anywhere">
            {match.title} <span className="text-muted">第{match.gameRound ?? match.round}戦</span>
          </span>
          <span className="shrink-0 text-action">結果を見る ›</span>
        </Link>
      ))}
    </section>
  );
}

export function ScoreHome() {
  const { user } = useAuth();
  const { data, error } = useData<RoomSummary[]>(`${api}/rooms`);
  return (
    <Frame
      nav={
        <>
          <Button asChild variant="solid-fill">
            <Link to="/score/new">＋ 卓を立てる</Link>
          </Button>
          <Link to="/score/results">全員の対戦履歴 →</Link>
        </>
      }
    >
      <h1 className="text-2xl font-bold">卓別の対戦</h1>
      {data ? (
        data.length ? (
          [true, false].map((mine) => {
            const rooms = data.filter(
              (room) => (room.owner.id === user?.id || room.players.some((p) => p.id === user?.id)) === mine,
            );
            return (
              rooms.length > 0 && (
                <div key={String(mine)} className="space-y-3">
                  <h2 className="text-base font-bold text-ink">{mine ? "参加・主催している卓" : "その他の卓"}</h2>
                  {rooms.map((room) => (
                    <RoomGroup key={room.roomId} room={room} />
                  ))}
                </div>
              )
            );
          })
        ) : (
          <p className={card}>現在卓はありません</p>
        )
      ) : (
        <p>{error || "読み込み中…"}</p>
      )}
      <p className="text-sm text-muted">卓は最終操作から24時間で終了します。発表した結果は対戦履歴に残ります。</p>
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
          <Link to={`/score/rooms/${encodeURIComponent(room)}`}>← 卓に戻る</Link>
        ) : state?.from === "game" && game ? (
          <Link to={`/games/${encodeURIComponent(game)}`}>← ゲーム詳細に戻る</Link>
        ) : undefined
      }
    >
      <h1 className="text-2xl font-bold">{game ? "このゲームの" : room ? "この卓の" : "全員の"}対戦履歴</h1>
      <form
        key={params.get("q")}
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          change(0, String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <Input
          type="search"
          name="q"
          defaultValue={params.get("q") ?? ""}
          aria-label="タイトルで検索"
          placeholder="タイトルで検索"
        />
        <Button variant="outline" className="shrink-0" type="submit">
          検索
        </Button>
      </form>
      {data ? <HistoryList items={data.items} /> : <p>{error || "読み込み中…"}</p>}
      <div className="flex items-center justify-between">
        {(page > 0 || data?.more) && <span className="text-sm text-muted">{page + 1}ページ目</span>}
        {page > 0 && (
          <Button variant="outline" type="button" onClick={() => change(page - 1)}>
            前へ
          </Button>
        )}
        {data?.more && (
          <Button variant="outline" className="ml-auto" type="button" onClick={() => change(page + 1)}>
            次へ
          </Button>
        )}
      </div>
    </Frame>
  );
}

function Choice({
  label,
  name,
  choices,
  onChoose,
}: {
  label: string;
  name: string;
  choices: string[];
  onChoose?: (index: number) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-base font-bold">{label}</legend>
      <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        {choices.map((choice, i) => (
          <label
            key={choice}
            htmlFor={`${name}-${i}`}
            className="flex cursor-pointer items-center justify-center gap-2 rounded border border-outline py-3 text-sm has-checked:border-action has-checked:bg-tint has-checked:font-bold has-checked:text-action"
          >
            <Radio id={`${name}-${i}`} name={name} defaultChecked={!i} value={i} onChange={() => onChoose?.(i)} />
            {choice}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ScoringRules({ gameId }: { gameId?: string }) {
  const [live, setLive] = useState(false);
  const [itemized, setItemized] = useState(false);
  const [names, setNames] = useState<string>();
  useEffect(() => {
    if (!gameId || !itemized || names !== undefined) return;
    const controller = new AbortController();
    request<string[]>(`${api}/categories?game=${encodeURIComponent(gameId)}`, { signal: controller.signal })
      .then((items) => {
        // 履歴の取得中に入力された内容を上書きしない。
        if (!controller.signal.aborted) setNames((draft) => draft ?? items.join("\n"));
      })
      .catch(() => {
        // 履歴が取得できなくても新しい項目を入力できる。
      });
    return () => controller.abort();
  }, [gameId, itemized, names]);
  return (
    <>
      <Choice label="得点の公開" name="live" choices={["最後に公開", "常時公開"]} onChoose={(i) => setLive(i === 1)} />
      {!live && (
        <div>
          <label className="flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              className="size-5 accent-action"
              checked={itemized}
              onChange={(e) => setItemized(e.target.checked)}
            />
            得点を項目ごとに入力する
          </label>
          {itemized && (
            <>
              <p className="mt-2 text-sm text-muted" id="category-help">
                1行に1項目、2〜8項目（各24文字以内）。会場では上から順に発表します。
              </p>
              <Textarea
                rows={3}
                name="categories"
                required
                aria-label="得点項目"
                aria-describedby="category-help"
                value={names ?? ""}
                onChange={(e) => setNames(e.target.value)}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}

export function TableChoices({ game }: { game: Pick<Game, "title" | "id"> }) {
  const { user } = useAuth();
  const { data, error } = useData<RoomSummary[]>(`${api}/rooms`);
  const next = data?.filter((room) => room.endedAt && user && canAdvance(room, user));
  const playing = data?.filter((room) => !room.endedAt && room.gameId === game.id);
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold wrap-anywhere">{game.title}で遊ぶ</h2>
      {!data && <p>{error || "卓を探しています…"}</p>}
      {next && next.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-bold">次の対戦を始められる卓</h3>
          {next.map((room) => (
            <Button asChild variant="outline" className="w-full justify-between gap-2 leading-snug" key={room.roomId}>
              <Link
                to={`/score/new?game=${game.id}`}
                state={{
                  table: { roomId: room.roomId, matchId: room.matchId, version: room.version, name: roomLabel(room) },
                }}
              >
                <span className="wrap-anywhere">
                  {roomLabel(room)} <span className="whitespace-nowrap">· {room.count}人</span>
                </span>
                <span className="shrink-0">この卓を使う ›</span>
              </Link>
            </Button>
          ))}
        </section>
      )}
      {playing && playing.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-bold">このゲームを遊んでいる卓</h3>
          {playing.map((room) => (
            <Button asChild variant="outline" className="w-full justify-between gap-2 leading-snug" key={room.roomId}>
              <Link to={`/score/rooms/${room.roomId}`}>
                <span className="wrap-anywhere">
                  {roomLabel(room)} <span className="whitespace-nowrap">· {room.count}人</span>
                </span>
                <span className="shrink-0">参加・観戦 ›</span>
              </Link>
            </Button>
          ))}
        </section>
      )}
      <Button asChild variant="solid-fill" className="w-full">
        <Link to={`/score/new?game=${game.id}`}>＋ 新しい卓を立てる</Link>
      </Button>
    </div>
  );
}

export function NewRoom() {
  const table = useLocation().state?.table;
  const [params] = useSearchParams();
  const game = params.get("game");
  const navigate = useNavigate();
  return (
    <Frame nav={game ? <Link to={`/games/${encodeURIComponent(game)}`}>← ゲーム詳細に戻る</Link> : undefined}>
      <h1 className="text-2xl font-bold">{table ? `${table.name}で次の対戦を始める` : "卓を立てる"}</h1>
      {!table && <p className="text-sm text-muted">卓名はフレンズの名前から自動で決まります。後から変更できます。</p>}
      <GameForm
        key={game}
        initial={game}
        submitLabel={table ? "この卓で開始" : "卓を立てる"}
        onSubmit={async (settings) => {
          try {
            const result = await request<{ roomId: string }>(
              table ? `${api}/rooms/${encodeURIComponent(table.roomId)}` : `${api}/rooms`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                  table
                    ? { ...settings, type: "changeGame", matchId: table.matchId, version: table.version }
                    : settings,
                ),
              },
            );
            navigate(`/score/rooms/${result.roomId}`, { replace: true });
          } catch (err) {
            if (!table || !(err instanceof ApiError) || err.status !== 409) throw err;
            navigate(`/score/rooms/${encodeURIComponent(table.roomId)}`, {
              replace: true,
              state: { tableConflict: true },
            });
          }
        }}
      />
    </Frame>
  );
}

export function GameForm({
  initial = null,
  submitLabel = "このゲームを開始",
  onSubmit,
  onCancel,
}: {
  initial?: string | null;
  submitLabel?: string;
  onSubmit: (settings: GameSettings) => Promise<void>;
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
      onChange={() => setError("")}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || (!manual && !selected)) return;
        const form = new FormData(e.currentTarget);
        const live = form.get("live") === "1";
        const categories = !live && form.has("categories") ? categoryLines(String(form.get("categories"))) : undefined;
        if (categories === null) {
          setError("得点項目は空行や重複を避け、各24文字以内で2〜8項目入力してください。");
          return;
        }
        setBusy(true);
        setError("");
        try {
          await onSubmit({
            gameId: selected?.id ?? null,
            title: selected?.title ?? String(form.get("title")).trim(),
            low: form.get("low") === "1",
            live,
            categories,
          });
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
            <span className="font-bold wrap-anywhere">{selected?.title ?? "ゲーム名を手入力"}</span>
            <button className="shrink-0 text-link text-sm py-2" type="button" onClick={() => select(null)}>
              選び直す
            </button>
          </div>
          {manual ? (
            <Input aria-label="ゲーム名" name="title" required maxLength={100} placeholder="例：カタン" />
          ) : (
            <p className="text-sm text-muted">所有者　{selected?.ownerName}</p>
          )}
        </div>
      ) : (
        <section>
          <h2 className="mb-3 font-bold">ゲーム一覧から選ぶ</h2>
          <Input
            type="search"
            aria-label="ゲーム一覧を検索"
            placeholder="ゲーム名・所有者で検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {loadError || !matches ? (
            <p>{loadError || "読み込み中…"}</p>
          ) : (
            <>
              {selection && <p>選択されたゲームは一覧にありません。</p>}
              <ul className="max-h-72 overflow-y-auto divide-y divide-line p-2">
                {matches.map((game) => (
                  <li key={game.id}>
                    <button
                      type="button"
                      className="w-full text-left flex items-center gap-3 p-2 hover:bg-tint"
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
                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-tint" aria-hidden>
                          🎲
                        </span>
                      )}
                      <span className="min-w-0 wrap-anywhere">
                        <b>{game.title}</b>
                        <span className="block text-sm text-muted">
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
          <button type="button" className="mt-3 text-link text-sm py-2" onClick={() => select("")}>
            ＋ ゲーム名を手入力
          </button>
        </section>
      )}
      {(manual || selected) && (
        <>
          <Choice label="勝利条件" name="low" choices={["高い方が勝ち", "低い方が勝ち"]} />
          <ScoringRules key={selection} gameId={selected?.id} />
          <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
            <li>
              <b>最後に公開</b>では、発表まで自分の得点だけが見えます。
            </li>
            <li>
              <b>常時公開</b>では、保存した得点がすぐ全員に見えます。
            </li>
            <li>どちらも発表後は全メンバーが対戦履歴で結果を見られます。</li>
          </ul>
          {error && <p role="alert">{error}</p>}
          <Button variant="solid-fill" className="w-full" type="submit" disabled={busy}>
            {submitLabel}
          </Button>
        </>
      )}
      {onCancel && (
        <Button variant="outline" className="w-full" type="button" disabled={busy} onClick={onCancel}>
          キャンセル
        </Button>
      )}
    </form>
  );
}
