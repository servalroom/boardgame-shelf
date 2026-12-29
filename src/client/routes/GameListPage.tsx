import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import type { Game, GameListItem } from "../../shared/types";
import { errorMessage, listGames } from "../api";
import { Avatar } from "../components/Avatar";
import { BottomSheet } from "../components/BottomSheet";
import { Die } from "../components/Die";
import { Button } from "../components/dads/Button";
import { Select } from "../components/dads/Select";
import { filterGames, type GameFilterCriteria, MAX_PLAYER_FILTER } from "../game-filter";
import { playersLabel } from "../game-format";
import { parseGameSort, sortGames } from "../game-sort";

const PLAYED_OPTIONS = [
  { value: null, label: "すべて" },
  { value: false, label: "未プレイ" },
  { value: true, label: "プレイ済み" },
];

const PLAYER_OPTIONS = Array.from({ length: MAX_PLAYER_FILTER }, (_, i) => i + 1);

function parseCriteria(params: URLSearchParams): GameFilterCriteria {
  const played = params.get("played");
  const playersRaw = params.get("players");
  const players = playersRaw ? Number(playersRaw) : Number.NaN;
  return {
    players: Number.isInteger(players) && players > 0 ? players : null,
    played: played === "true" || played === "false" ? played === "true" : null,
    keyword: params.get("q") ?? "",
    ownerId: params.get("owner"),
  };
}

function Owner({ game }: { game: Game }) {
  return (
    <>
      <Avatar size="small" person={{ displayName: game.ownerName, avatarUrl: game.ownerAvatarUrl }} />
      <span className="truncate">{game.ownerName}</span>
    </>
  );
}

function chipClass(active: boolean): string {
  return `min-h-10 rounded border text-sm ${
    active ? "border-action bg-action font-bold text-white" : "border-outline text-ink hover:bg-tint"
  }`;
}

export function GameListPage() {
  const [games, setGames] = useState<GameListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    listGames()
      .then(setGames)
      .catch((err: unknown) => setError(errorMessage(err, "一覧の取得に失敗しました")));
  }, []);

  // 新規の一覧は先頭から表示し、履歴の復元はカードが並ぶまで待つ。
  const loaded = games !== null;
  useLayoutEffect(() => {
    const key = window.history.state?.gameListScrollKey;
    if (!key) window.scrollTo(0, 0);
    else if (loaded) window.scrollTo(0, Number(sessionStorage.getItem(key)));
  }, [loaded]);

  useLayoutEffect(() => {
    if (!loaded) return;
    // 絞り込みで履歴が置き換わる場合も、保存先は元の一覧の履歴に固定する。
    const state = window.history.state;
    // 直接アクセス時の location.key は常に "default" なので履歴ごとに採番する。
    const key =
      state?.gameListScrollKey ?? `game-list:${location.key === "default" ? crypto.randomUUID() : location.key}`;
    if (!state?.gameListScrollKey) {
      window.history.replaceState({ ...state, gameListScrollKey: key }, "");
    }

    let y = window.scrollY;
    const track = () => {
      y = window.scrollY;
    };
    const save = () => {
      if (y === 0) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, String(y));
    };
    window.addEventListener("scroll", track);
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [loaded, location.key]);

  const criteria = useMemo(() => parseCriteria(searchParams), [searchParams]);

  const owners = useMemo(() => {
    if (!games) return [];
    const map = new Map<string, Game>();
    for (const g of games) {
      map.set(g.ownerId, g);
    }
    return [...map.entries()].sort((a, b) => a[1].ownerName.localeCompare(b[1].ownerName, "ja"));
  }, [games]);

  const sort = parseGameSort(searchParams.get("sort"));
  const filtered = useMemo(() => (games ? sortGames(filterGames(games, criteria), sort) : []), [games, criteria, sort]);

  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(searchParams);
  const draftCriteria = parseCriteria(draft);
  function updateParam(key: string, value: string | null) {
    const next = new URLSearchParams(draft);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setDraft(next);
  }
  const chips: [string, string][] = [];
  if (criteria.players)
    chips.push(["players", `${criteria.players}人${criteria.players >= MAX_PLAYER_FILTER ? "以上" : ""}`]);
  if (criteria.ownerId)
    chips.push(["owner", owners.find(([id]) => id === criteria.ownerId)?.[1].ownerName ?? "所有者"]);
  if (criteria.played !== null) chips.push(["played", criteria.played ? "プレイ済み" : "未プレイ"]);
  if (sort) chips.push(["sort", sort === "time-asc" ? "時間が短い順" : "時間が長い順"]);
  const badge = chips.length;
  if (criteria.keyword) chips.unshift(["q", criteria.keyword]);
  const loading = !games && !error;
  return (
    <main className="mx-auto max-w-4xl px-4 pb-28">
      <h1 className="sr-only">ゲーム一覧</h1>
      <div className="my-2 flex items-center justify-between">
        <p role="status" className="text-sm text-muted">
          {loading && (
            <span className="block h-7 w-20 rounded bg-line motion-safe:animate-pulse">
              <span className="sr-only">読み込み中</span>
            </span>
          )}
          {games && (
            <>
              <b className="text-xl text-ink">{filtered.length}</b> 件
              {filtered.length !== games.length && ` / 全${games.length}件`}
            </>
          )}
        </p>
        <button
          type="button"
          disabled={!games}
          aria-label={`絞り込み・並び替え（${badge}件適用中）`}
          aria-haspopup="dialog"
          className="relative grid size-11 place-items-center rounded-full text-action hover:bg-tint"
          onClick={() => {
            setDraft(searchParams);
            dialog.current?.showModal();
          }}
        >
          <svg
            className="size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M2 7h4m4 0h12M2 17h12m4 0h4" />
            <circle cx="8" cy="7" r="2" />
            <circle cx="16" cy="17" r="2" />
          </svg>
          {badge > 0 && (
            <span className="absolute top-0 right-0 grid size-5 place-items-center rounded-full bg-action text-xs font-bold text-white">
              {badge}
            </span>
          )}
        </button>
      </div>
      {chips.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {chips.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-label={`${label}を解除`}
              className="flex min-h-9 max-w-full items-center gap-2 rounded-full bg-tint px-3 text-sm text-action hover:bg-tint-strong"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete(key);
                setSearchParams(next, { replace: true });
              }}
            >
              <span className="truncate">{label}</span> ×
            </button>
          ))}
        </div>
      )}
      <BottomSheet dialog={dialog} title="絞り込み・並び替え" onApply={() => setSearchParams(draft, { replace: true })}>
        <fieldset
          aria-labelledby="players-filter"
          className="min-w-0 space-y-2 sm:flex sm:items-center sm:gap-4 sm:space-y-0"
        >
          <p id="players-filter" className="w-20 shrink-0 text-sm font-bold">
            プレイ人数
          </p>
          <div className="grid grid-cols-4 gap-1 min-[360px]:grid-cols-8 sm:flex sm:gap-2">
            {PLAYER_OPTIONS.map((n, i) => (
              <button
                key={n}
                type="button"
                onClick={() => updateParam("players", draftCriteria.players === n ? null : String(n))}
                aria-pressed={draftCriteria.players === n}
                aria-label={n === MAX_PLAYER_FILTER ? `${n}人以上` : `${n}人`}
                className={`${chipClass(draftCriteria.players === n)} px-0 sm:w-11`}
              >
                {i === PLAYER_OPTIONS.length - 1 ? `${n}+` : n}
              </button>
            ))}
          </div>
        </fieldset>
        {owners.length > 0 && (
          <fieldset
            aria-labelledby="owner-filter"
            className="min-w-0 space-y-2 sm:flex sm:items-start sm:gap-4 sm:space-y-0"
          >
            <p id="owner-filter" className="w-20 shrink-0 text-sm font-bold sm:py-2">
              所有者
            </p>
            <div className="flex min-w-0 flex-wrap gap-2">
              {owners.map(([id, game]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateParam("owner", draftCriteria.ownerId === id ? null : id)}
                  aria-pressed={draftCriteria.ownerId === id}
                  className={`${chipClass(draftCriteria.ownerId === id)} inline-flex max-w-full items-center gap-1.5 px-3`}
                >
                  <Owner game={game} />
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset
          aria-labelledby="played-filter"
          className="min-w-0 space-y-2 sm:flex sm:items-center sm:gap-4 sm:space-y-0"
        >
          <p id="played-filter" className="w-20 shrink-0 text-sm font-bold">
            プレイ経験
          </p>
          <div className="grid grid-cols-3 gap-2 sm:flex">
            {PLAYED_OPTIONS.map(({ value, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={draftCriteria.played === value}
                className={`${chipClass(draftCriteria.played === value)} sm:px-4`}
                onClick={() => updateParam("played", value === null ? null : String(value))}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <label htmlFor="game-sort" className="mt-4 flex items-center gap-4 text-sm font-bold">
          <span className="w-20 shrink-0">並び替え</span>
          <Select
            id="game-sort"
            className="sm:max-w-64"
            value={parseGameSort(draft.get("sort")) ?? ""}
            onChange={(e) => updateParam("sort", e.target.value || null)}
          >
            <option value="">登録が新しい順</option>
            <option value="time-asc">時間が短い順</option>
            <option value="time-desc">時間が長い順</option>
          </Select>
        </label>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const next = new URLSearchParams(draft);
              for (const key of ["players", "owner", "played", "sort"]) next.delete(key);
              setDraft(next);
            }}
          >
            リセット
          </Button>
          <Button type="submit" variant="solid-fill" className="flex-1">
            {games && filterGames(games, draftCriteria).length}件を表示
          </Button>
        </div>
      </BottomSheet>
      <Link
        to="/games/new"
        aria-label="ゲームを登録"
        className="fixed right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 grid size-14 place-items-center rounded-full bg-action text-white shadow-lg hover:bg-key-1000"
      >
        <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path d="M12 4v16M4 12h16" />
        </svg>
      </Link>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {games && games.length === 0 && <p className="text-muted">まだゲームが登録されていません。</p>}
      {games && games.length > 0 && filtered.length === 0 && (
        <p className="text-muted">条件に合うゲームがありません。</p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
        {loading &&
          [1, 2, 3, 4, 5, 6].map((id) => (
            <li
              key={id}
              aria-hidden="true"
              className="overflow-hidden rounded-lg border border-line motion-safe:animate-pulse"
            >
              <div className="aspect-[4/3] w-full bg-line" />
              <div className="p-3">
                <div className="flex h-6 items-center">
                  <div className="h-4 w-4/5 rounded bg-line" />
                </div>
                <div className="flex h-5 items-center">
                  <div className="h-3 w-1/2 rounded bg-line" />
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <div className="size-5 rounded-full bg-line" />
                  <div className="h-3 w-1/3 rounded bg-line" />
                </div>
              </div>
            </li>
          ))}
        {filtered.map((game) => (
          <li key={game.id}>
            <Link
              to={`/games/${game.id}`}
              state={{ from: "game-list", search: location.search }}
              className="group block h-full overflow-hidden rounded-lg border border-line bg-white hover:border-action active:border-action"
            >
              <div className="relative aspect-[4/3] w-full bg-surface">
                {game.playedByMe && (
                  <span className="absolute top-2 left-2 rounded-full bg-white px-2 py-1 text-xs font-bold text-action shadow-sm">
                    ✓ プレイ済み
                  </span>
                )}
                {game.thumbnailUrl ? (
                  <img src={game.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-line">
                    <Die className="size-10 -rotate-12" />
                  </div>
                )}
              </div>
              <div className="p-3">
                <p className="line-clamp-2 font-bold text-action underline-offset-4 wrap-anywhere group-hover:underline">
                  {game.title}
                </p>
                <p className="text-sm text-muted">{playersLabel(game)}</p>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
                  <Owner game={game} />
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
