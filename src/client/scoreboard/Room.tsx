import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import {
  type Action,
  canAdvance,
  canManage,
  type Match,
  otherScores,
  type Player,
  type Room,
  winners,
} from "../../shared/scoreboard";
import type { User } from "../../shared/types";
import { ApiError, request } from "../api";
import { useAuth } from "../auth-context";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/dads/Button";
import { Input } from "../components/dads/Input";
import { Confetti, useCelebration } from "./Confetti";
import { api, card, dateLabel, Frame, GameForm, roomLabel, useData } from "./Home";
import { calculateBreakdown, calculateScore } from "./score-calculator";
import { useRoom } from "./useRoom";

function Rename({ room, act, busy }: Pick<Controls, "room" | "act" | "busy">) {
  const [editing, setEditing] = useState(false);
  if (!editing)
    return (
      <button type="button" className="ml-3 text-link text-sm font-medium py-2" onClick={() => setEditing(true)}>
        卓名を変更
      </button>
    );
  return (
    <form
      className="my-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const roomName = String(new FormData(e.currentTarget).get("name")).trim();
        if (roomName === room.roomName) setEditing(false);
        else act({ type: "rename", roomName });
      }}
    >
      <Input aria-label="卓名" name="name" required maxLength={100} defaultValue={roomLabel(room)} />
      <p className="text-sm text-muted">発表済みの結果には当時の卓名が残ります。</p>
      <div className="flex gap-2">
        <Button variant="solid-fill" type="submit" disabled={busy}>
          保存
        </Button>
        <Button variant="outline" type="button" onClick={() => setEditing(false)}>
          キャンセル
        </Button>
      </div>
    </form>
  );
}
function Heading({ match, edit }: { match: Match; edit?: React.ReactNode }) {
  return (
    <div>
      <div className="text-sm text-muted wrap-anywhere">
        {roomLabel(match)}
        {edit}
      </div>
      <p className="text-sm font-bold text-action">
        第{match.gameRound ?? match.round}戦　·　{match.low ? "低い" : "高い"}方が勝ち　·　
        {match.live ? "常時公開" : "最後に公開"}
      </p>
      <h1 className="mt-1 text-2xl font-bold wrap-anywhere">{match.title}</h1>
      <p className="mt-1 text-sm text-muted">
        {match.owner.displayName} 主催 {match.endedAt && ` · ${dateLabel(match.endedAt)}`}
      </p>
    </div>
  );
}
function Results({ match }: { match: Match }) {
  const first = winners(match);
  const rest = otherScores(match, first);
  return (
    <>
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center">
        <h2 className="mb-5 text-lg font-bold text-amber-900">🎉 おめでとう！</h2>
        <div className="flex flex-wrap justify-center gap-6">
          {first.map((p) => (
            <div key={p.id} className="min-w-0 wrap-anywhere">
              <Avatar person={p} />
              <div className="mt-2 font-bold">{p.displayName}</div>
              <div className="text-3xl font-bold">
                {Number(p.points) / 100}
                <span className="text-base"> 点</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {rest.length > 0 && (
        <ul className={`${card} divide-y divide-line py-1`}>
          {rest.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Avatar person={p} />
              <span className="min-w-0 flex-1 wrap-anywhere">{p.displayName}</span>
              <span>{Number(p.points) / 100} 点</span>
            </li>
          ))}
        </ul>
      )}
      {match.endedAt && match.categories && (
        <details className={card}>
          <summary className="font-bold text-action">得点の内訳</summary>
          {[...first, ...rest].map((p) => (
            <div key={p.id} className="mt-4">
              <h3 className="font-bold wrap-anywhere">{p.displayName}</h3>
              <dl className="mt-1 divide-y divide-line text-sm">
                {match.categories?.map((name, i) => (
                  <div key={name} className="flex justify-between gap-3 py-1">
                    <dt className="wrap-anywhere">{name}</dt>
                    <dd className="shrink-0 tabular-nums">
                      {p.breakdown?.[i] == null ? "—" : `${p.breakdown[i] / 100} 点`}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </details>
      )}
    </>
  );
}

export function ResultPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const history = state?.from === "history";
  const sameRoom = history && new URLSearchParams(state.search).has("room");
  const { data, error } = useData<Match>(`${api}/results/${encodeURIComponent(id ?? "")}`);
  return (
    <Frame
      nav={
        history ? (
          <button type="button" onClick={() => navigate(-1)}>
            ← 元の履歴一覧に戻る
          </button>
        ) : state?.from === "home" ? (
          <Link to="/score">← スコアボードに戻る</Link>
        ) : state?.from === "room" && data ? (
          <Link to={`/score/rooms/${data.roomId}`}>← 卓に戻る</Link>
        ) : (
          <Link to="/score/results">全員の対戦履歴を見る</Link>
        )
      }
    >
      <p className="font-bold">対戦結果</p>
      {data ? (
        <>
          <Heading match={data} />
          <Results match={data} />
          {!sameRoom && (
            <Button asChild variant="outline">
              <Link to={`/score/results?room=${data.roomId}`}>この卓の履歴を見る</Link>
            </Button>
          )}
        </>
      ) : (
        <p>{error || "読み込み中…"}</p>
      )}
    </Frame>
  );
}

function Cast({ room }: { room: Room }) {
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  async function send() {
    setSending(true);
    setNotice("");
    try {
      const { sent } = await request<{ sent: boolean }>(`${api}/rooms/${room.roomId}/matches/${room.matchId}/venue`, {
        method: "POST",
        signal: AbortSignal.timeout(10000),
      });
      setNotice(sent ? "会場の操作画面に送りました" : "会場の操作画面が接続されていません");
    } catch (error) {
      setNotice(
        error instanceof ApiError && [403, 404, 409].includes(error.status)
          ? error.message
          : "送信できませんでした。もう一度お試しください",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="mt-5 flex flex-col items-center gap-3 border-t border-line pt-5">
      <Button variant="outline" type="button" disabled={sending} onClick={send}>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-6 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M12 17v4M7 21h10" />
        </svg>
        {sending ? "送信中…" : "会場に映す"}
      </Button>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </div>
  );
}

function Invite({ cast }: { cast?: Room }) {
  const [hint, setHint] = useState("");
  const url = location.origin + location.pathname.replace(/\/$/, "");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setHint("コピーしました");
    } catch {
      setHint(`次のURLをコピーしてください　${url}`);
    }
  }
  return (
    <section className={`${card} text-center`}>
      <h2 className="font-bold">卓に招待</h2>
      <QRCodeSVG value={url} size={144} className="mx-auto my-5" />
      <Input readOnly aria-label="招待リンク" onFocus={(e) => e.target.select()} value={url} />
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button
          variant="solid-fill"
          type="button"
          onClick={async () => {
            setHint("");
            try {
              if (navigator.share) await navigator.share({ title: "卓に招待", url });
              else {
                await navigator.clipboard.writeText(url);
                setHint("共有用のリンクをコピーしました");
              }
            } catch (error) {
              if (!(error instanceof DOMException && error.name === "AbortError"))
                setHint("上のURLをコピーして共有してください");
            }
          }}
        >
          共有
        </Button>
        <Button variant="outline" type="button" onClick={copy}>
          リンクをコピー
        </Button>
      </div>
      <p className="text-sm wrap-anywhere" role="status">
        {hint}
      </p>
      {cast && <Cast key={cast.matchId} room={cast} />}
    </section>
  );
}

type Controls = { room: Room; user: User; act: (a: Action) => Promise<boolean>; busy: boolean };
type PlayerControls = Pick<Controls, "busy" | "act"> & { me: Player };

function ConfirmedScore({ me, busy, act }: PlayerControls) {
  return (
    <div className={`${card} flex items-center justify-between gap-2`}>
      <div>
        あなたの得点 <b>{Number(me.points) / 100} 点</b>
      </div>
      <Button variant="outline" type="button" disabled={busy} onClick={() => act({ type: "edit" })}>
        修正する
      </Button>
    </div>
  );
}

function BreakdownInput({ me, categories, busy, act }: PlayerControls & { categories: string[] }) {
  const [values, setValues] = useState(() => categories.map(() => ""));
  // 他の端末で確定した内訳も、確定を取り消す直前の状態で手元に残す。
  useEffect(() => {
    if (me.breakdown) setValues(me.breakdown.map((n) => String(n / 100)));
  }, [me.breakdown]);
  if (me.ready) return <ConfirmedScore me={me} busy={busy} act={act} />;
  const { total, breakdown, invalid, overflow } = calculateBreakdown(values, categories.length);
  function update(i: number, value: string) {
    setValues(values.map((v, index) => (index === i ? value : v)));
  }
  return (
    <form
      className={card}
      onSubmit={(e) => {
        e.preventDefault();
        if (total !== null && !busy) act({ type: "score", breakdown });
      }}
    >
      <h2 className="flex items-center gap-3 font-bold wrap-anywhere">
        <Avatar person={me} />
        {me.displayName} の得点
      </h2>
      <div className="my-3 space-y-2">
        {categories.map((name, i) => (
          <div key={name} className="flex items-center gap-2">
            <label className="flex-1 min-w-0 text-sm font-medium wrap-anywhere" htmlFor={`score-${i}`}>
              {name}
            </label>
            <Input
              id={`score-${i}`}
              className="w-2/5 text-right tabular-nums"
              aria-describedby="score-help"
              isError={invalid[i]}
              required
              inputMode="decimal"
              autoComplete="off"
              placeholder="点数"
              disabled={busy}
              value={values[i]}
              onChange={(e) => update(i, e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              className="min-w-12 px-2"
              aria-label={`${name}の符号を切り替える`}
              disabled={busy}
              onClick={() => update(i, breakdown[i].startsWith("-") ? breakdown[i].slice(1) : `-${breakdown[i]}`)}
            >
              ±
            </Button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <output className="min-w-0 text-lg font-bold text-action wrap-anywhere">
          合計 {total === null ? "—" : total / 100} 点
        </output>
        <Button type="submit" variant="solid-fill" className="shrink-0" disabled={busy || total === null}>
          確定
        </Button>
      </div>
      <p
        id="score-help"
        className={`mt-2 text-sm leading-6 ${invalid.includes(true) || overflow ? "text-danger" : "text-muted"}`}
      >
        {invalid.includes(true)
          ? "整数12桁、小数2桁以内で点数を入力してください。"
          : overflow
            ? "合計点が入力できる範囲を超えています。"
            : "すべての項目に入力してください。±で符号を切り替えます。発表まで自分だけに見えます。"}
      </p>
    </form>
  );
}

function ScoreInput({ room, user, busy, act }: Controls) {
  const me = room.players.find((p) => p.id === user.id);
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [totals, setTotals] = useState<number[]>(() => (me?.points == null ? [] : [me.points]));
  // 他端末での確定も反映する。修正開始で points が null になったときは直前の確定値を残す。
  const points = me?.points;
  useEffect(() => {
    if (points != null) {
      setValue("");
      setTotals([points]);
    }
  }, [points]);
  if (!me)
    return (
      <div className={card}>
        <p className="mb-3 text-sm font-medium">観戦中 · {user.displayName}</p>
        <Button
          variant="solid-fill"
          className="w-full"
          type="button"
          disabled={busy}
          onClick={() => act({ type: "join" })}
        >
          プレイヤーとして参加
        </Button>
        <p className="mt-3 text-sm leading-6 text-muted">
          観戦のみなら操作は不要です。発表後の得点はメンバー全員の履歴に残ります。
        </p>
      </div>
    );
  if (me.ready && !room.live) return <ConfirmedScore me={me} busy={busy} act={act} />;
  const total = totals.at(-1) ?? null;
  const { add, subtract, save, invalid } = calculateScore(total, value);
  function apply(next: number | null) {
    if (next === null) return;
    setTotals([...totals, next]);
    setValue("");
    field.current?.focus();
  }
  return (
    <form
      className={card}
      onSubmit={async (e) => {
        e.preventDefault();
        if (save === null || busy) return;
        const saved = await act({ type: "score", value: String(save / 100) });
        // 同じ点数の再保存では points が変化しない。
        if (saved && save === points) {
          setTotals([save]);
          setValue("");
        }
      }}
    >
      <label className="flex items-center gap-3 font-bold" htmlFor="score">
        <Avatar person={me} />
        {me.displayName} の得点
      </label>
      <div className="mt-3 flex gap-2">
        <Input
          ref={field}
          aria-describedby="score-help"
          aria-invalid={invalid}
          inputMode="decimal"
          autoComplete="off"
          placeholder="点数"
          disabled={busy}
          id="score"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {(
          [
            ["＋", "足し算", add],
            ["−", "引き算", subtract],
          ] as const
        ).map(([symbol, label, next]) => (
          <Button
            variant="outline"
            className="min-w-12 px-2 text-xl"
            type="button"
            key={label}
            aria-label={label}
            disabled={busy || next === null}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(next)}
          >
            {symbol}
          </Button>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <output htmlFor="score" className="min-w-0 text-lg font-bold text-action wrap-anywhere">
          {total === null && save !== null ? "入力値" : "合計"} {(total ?? save ?? 0) / 100} 点
        </output>
        <Button variant="solid-fill" className="shrink-0" type="submit" disabled={save === null || busy}>
          {room.live ? "保存" : "確定"}
        </Button>
      </div>
      {total !== null && (
        <div className="mt-3 flex gap-2 text-sm font-medium">
          {totals.length > 1 && (
            <Button
              variant="outline"
              className="flex-1 px-2"
              type="button"
              disabled={busy}
              onClick={() => setTotals(totals.slice(0, -1))}
            >
              ひとつ戻す
            </Button>
          )}
          <Button
            variant="outline"
            className="flex-1 px-2"
            type="button"
            disabled={busy}
            onClick={() => {
              setTotals([]);
              setValue("");
              field.current?.focus();
            }}
          >
            クリア
          </Button>
        </div>
      )}
      <p id="score-help" className={`mt-2 text-sm leading-6 ${invalid ? "text-danger" : "text-muted"}`}>
        {invalid
          ? "整数12桁、小数2桁以内で点数を入力してください。"
          : value.trim() && total !== null
            ? "＋で合計に足すか、−で合計から引いてください。"
            : "点数を入力して＋で足し、−で引きます。"}
        {room.live ? "保存すると合計点が全員に表示されます。" : "発表まで自分だけに見えます。"}
      </p>
    </form>
  );
}

function Publish({ room, busy, act }: Controls) {
  const dialog = useRef<HTMLDialogElement>(null);
  const verb = room.live ? "ゲーム終了" : "発表する";
  return (
    <>
      <Button
        variant="solid-fill"
        className="w-full"
        type="button"
        disabled={busy}
        onClick={() => dialog.current?.showModal()}
      >
        {verb}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="publish-title"
        className="m-auto w-96 max-w-[92vw] rounded-lg p-5 text-ink backdrop:bg-slate-950/50"
      >
        <h2 id="publish-title" className="font-bold text-lg wrap-anywhere">
          {room.title} 第{room.gameRound ?? room.round}戦
        </h2>
        <p className="my-3">この{room.players.length}人の得点を発表しますか？</p>
        <ul className="max-h-[35vh] overflow-auto space-y-2">
          {room.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 wrap-anywhere">
              <Avatar person={p} />
              {p.displayName}
            </li>
          ))}
        </ul>
        <p className="my-4 text-sm text-muted">結果は全メンバーに公開され、履歴に残ります。発表後は変更できません。</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={() => dialog.current?.close()}>
            キャンセル
          </Button>
          <Button
            variant="solid-fill"
            type="button"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              act({ type: "publish" });
            }}
          >
            {verb}
          </Button>
        </div>
      </dialog>
    </>
  );
}

function InProgress(props: Controls) {
  const { room, user, busy, act } = props;
  const manage = canManage(room, user);
  const waiting = room.players.filter((p) => !p.ready);
  const ready = room.players.length > 0 && !waiting.length;
  const playing = room.players.find((p) => p.id === user.id);
  const advance = canAdvance(room, user);
  return (
    <>
      {playing && room.categories && !room.live ? (
        <BreakdownInput key={playing.id} me={playing} categories={room.categories} busy={busy} act={act} />
      ) : (
        <ScoreInput key={playing ? "player" : "spectator"} {...props} />
      )}
      <section className={card}>
        <h2 className="font-bold">
          入力済み　{room.players.length - waiting.length} / {room.players.length} 人
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {room.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-3 text-sm">
              <Avatar person={p} />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {p.displayName}
                {room.owner.id === p.id && "（オーナー）"}
              </span>
              <span className={p.ready ? "font-bold text-success" : "text-muted"}>
                {p.ready ? (room.live ? `${Number(p.points) / 100} 点` : "✓ 確定") : "未入力"}
              </span>
              {manage && !p.ready && p.id !== user.id && (
                <button
                  type="button"
                  className="text-danger underline underline-offset-4 px-1 py-3"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(`${p.displayName} を参加者から外しますか？`)) act({ type: "remove", id: p.id });
                  }}
                >
                  外す
                </button>
              )}
            </li>
          ))}
        </ul>
        <p role="status" className="my-3 rounded-lg bg-tint p-3 text-sm text-action wrap-anywhere">
          {!room.players.length
            ? "参加者を待っています"
            : waiting.length
              ? `${waiting.map((p) => p.displayName).join("、")} の入力を待っています`
              : advance
                ? "全員の入力が完了しました！"
                : "結果発表を待っています"}
        </p>
        {advance && ready && <Publish key={room.version} {...props} />}
        {playing && (
          <button
            className="mt-2 w-full py-3 text-sm text-muted"
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("参加をやめると自分の得点が消えます。参加をやめますか？")) act({ type: "leave" });
            }}
          >
            参加をやめる
          </button>
        )}
      </section>
    </>
  );
}

export function RoomPage() {
  const { id } = useParams();
  return <RoomView id={id ?? ""} key={id} />;
}
function RoomView({ id }: { id: string }) {
  const { user } = useAuth();
  const { room, busy, error, act, gone } = useRoom(id);
  const { state } = useLocation();
  const navigate = useNavigate();
  const [changing, setChanging] = useState("");
  const celebrate = useCelebration(room);
  if (gone)
    return (
      <Frame>
        <p>卓が削除されたか、有効期限が切れました。</p>
        <Button asChild variant="outline">
          <Link to={`/score/results?room=${id}`}>過去の結果を見る</Link>
        </Button>
      </Frame>
    );
  if (!room || !user)
    return (
      <Frame>
        <p>{error || "読み込み中…"}</p>
      </Frame>
    );
  const manage = canManage(room, user);
  return (
    <Frame>
      {state?.tableConflict && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 p-4 text-sm text-amber-900"
        >
          卓の状態が変わったため、最新の状態を表示しています。対戦内容を確認してください。
          <button
            type="button"
            className="shrink-0 p-2 font-bold"
            onClick={() => navigate(".", { replace: true, state: null })}
          >
            閉じる
          </button>
        </div>
      )}
      <Heading
        match={room}
        edit={room.owner.id === user.id && <Rename key={room.roomName} room={room} act={act} busy={busy} />}
      />
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 p-4 text-danger">
          {error}
        </p>
      )}
      {room.endedAt ? (
        <>
          {celebrate && <Confetti />}
          <Results match={room} />
          {changing === room.matchId ? (
            <GameForm
              onSubmit={async (settings) => {
                await act({ type: "changeGame", ...settings });
              }}
              onCancel={() => setChanging("")}
            />
          ) : (
            <div className="flex flex-wrap justify-center gap-2">
              {canAdvance(room, user) && (
                <>
                  <Button variant="solid-fill" type="button" disabled={busy} onClick={() => act({ type: "rematch" })}>
                    もう一度遊ぶ
                  </Button>
                  <Button variant="outline" type="button" disabled={busy} onClick={() => setChanging(room.matchId)}>
                    別のゲームを遊ぶ
                  </Button>
                </>
              )}
              <Button asChild variant="outline">
                <Link state={{ from: "room" }} to={`/score/results/${room.matchId}`}>
                  今回の結果を開く
                </Link>
              </Button>
            </div>
          )}
        </>
      ) : (
        <InProgress key={room.matchId} room={room} user={user} act={act} busy={busy} />
      )}
      <Invite cast={room.owner.id === user.id && room.endedAt === null ? room : undefined} />
      <Link
        state={{ from: "room" }}
        className="block text-link text-sm font-medium"
        to={`/score/results?room=${room.roomId}`}
      >
        この卓の履歴 →
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>有効期限 {dateLabel(room.expiresAt)}</span>
        {manage && (
          <button
            type="button"
            disabled={busy}
            className="text-danger underline underline-offset-4 py-3"
            onClick={() => {
              if (confirm("卓を閉じますか？ 未発表の得点は消えます。発表済みの履歴は残ります。"))
                act({ type: "delete" });
            }}
          >
            卓を閉じる
          </button>
        )}
      </div>
    </Frame>
  );
}
