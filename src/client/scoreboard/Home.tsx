import { type ReactNode, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Summary } from "../../shared/scoreboard";
import { errorMessage, request } from "../api";

export const api = "/api/score";
export const primary =
  "inline-flex justify-center items-center rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-600";
export const secondary =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50";
export const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
export const input =
  "min-w-0 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:outline-indigo-600";

export function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-6 pb-16 text-slate-900">
      <nav className="flex items-center justify-between text-sm font-medium text-indigo-700">
        <Link to="/score">スコアボード</Link>
        <Link to="/score/results">対戦履歴 →</Link>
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
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function List({ items, history = false }: { items: Summary[]; history?: boolean }) {
  if (!items.length)
    return (
      <p className={`${card} text-sm text-slate-500`}>{history ? "対戦結果はありません" : "現在ルームはありません"}</p>
    );
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {items.map((item) => (
        <li key={item.matchId}>
          <Link
            className="flex items-center justify-between gap-3 p-4 hover:bg-indigo-50"
            to={history ? `/score/results/${item.matchId}` : `/score/rooms/${item.roomId}`}
          >
            <div className="min-w-0">
              <div className="text-xs text-slate-500">
                {history && item.endedAt ? dateLabel(item.endedAt) : `${item.owner.displayName} 主催`} · 第{item.round}
                戦 · {item.count}人
              </div>
              <div className="mt-1 font-semibold wrap-anywhere">{item.title}</div>
            </div>
            <span className="shrink-0 text-sm font-medium text-indigo-700">
              {history
                ? item.myPoints === null
                  ? "結果"
                  : `自分 ${item.myPoints / 100}点`
                : item.endedAt
                  ? "発表済み"
                  : "参加・観戦"}{" "}
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
export function ScoreHome() {
  const { data, error } = useData<Summary[]>(`${api}/rooms`);
  return (
    <Frame>
      <div className="rounded-2xl bg-indigo-950 p-6 text-white">
        <h1 className="text-2xl font-bold">みんなで得点発表</h1>
        <p className="mt-2 mb-5 text-sm text-indigo-100">点数を持ち寄って、勝った人をお祝いしよう。</p>
        <Link className={secondary} to="/score/new">
          ＋ ルームを作る
        </Link>
      </div>
      <h2 className="text-lg font-bold">ルーム一覧</h2>
      {data ? <List items={data} /> : <p>{error || "読み込み中…"}</p>}
      <p className="text-sm text-slate-500">
        ルームは最終操作から24時間で終了します。発表した結果は対戦履歴に残ります。
      </p>
    </Frame>
  );
}

export function History() {
  const [params, setParams] = useSearchParams();
  const game = params.get("game"),
    room = params.get("room");
  const page = Number(params.get("page") || 0);
  const { data, error } = useData<{ items: Summary[]; more: boolean }>(`${api}/results?${params}`);
  function change(nextPage: number, q = params.get("q")) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    if (q) next.set("q", q);
    else next.delete("q");
    setParams(next);
  }
  return (
    <Frame>
      <h1 className="text-2xl font-bold">{game ? "このゲームの" : room ? "このルームの" : ""}対戦履歴</h1>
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
      {data ? <List items={data.items} history /> : <p>{error || "読み込み中…"}</p>}
      <div className="flex justify-between">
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
  return (
    <Frame>
      <h1 className="text-2xl font-bold">ルームを作る</h1>
      {game ? <FromGame key={game} game={game} /> : <CreateForm />}
    </Frame>
  );
}
function FromGame({ game }: { game: string }) {
  const { data, error } = useData<{ title: string }>(`/api/games/${encodeURIComponent(game)}`);
  return data ? <CreateForm gameId={game} title={data.title} /> : <p>{error || "読み込み中…"}</p>;
}
function CreateForm({ gameId, title }: { gameId?: string; title?: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={`${card} space-y-6`}
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const result = await request<{ roomId: string }>(`${api}/rooms`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: data.get("title"),
              gameId,
              low: data.get("low") === "1",
              live: data.get("live") === "1",
            }),
          });
          navigate(`/score/rooms/${result.roomId}`, { replace: true });
        } catch (e) {
          setError(errorMessage(e, "作成できませんでした"));
          setBusy(false);
        }
      }}
    >
      <label className="block text-sm font-semibold">
        タイトル
        <input
          name="title"
          required
          maxLength={100}
          defaultValue={title}
          className={`${input} mt-2 font-normal`}
          placeholder="例：カタン"
        />
      </label>
      <Choice label="勝利条件" name="low" choices={["高い方が勝ち", "低い方が勝ち"]} />
      <Choice label="得点の公開" name="live" choices={["一斉公開", "常時公開"]} />
      <p className="text-sm leading-6 text-slate-600">
        常時公開では保存した得点がすぐ全員に見えます。どちらも発表後の結果はログイン済みの全メンバーに公開され、履歴に残ります。
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={`${primary} w-full`}>
        作成して招待する
      </button>
    </form>
  );
}
