import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import type { Game, GameListItem } from "../../shared/types";
import { errorMessage, listGames } from "../api";
import { Avatar } from "../components/Avatar";
import { Die } from "../components/Die";
import { Button } from "../components/dads/Button";
import { Input } from "../components/dads/Input";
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

  function updateParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams);
    if (value === null) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  }

  function togglePlayers(n: number) {
    updateParam("players", criteria.players === n ? null : String(n));
  }

  function toggleOwner(id: string) {
    updateParam("owner", criteria.ownerId === id ? null : id);
  }

  const hasActiveFilter =
    criteria.played !== null || criteria.players !== null || criteria.keyword !== "" || criteria.ownerId !== null;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-16">
      <h1 className="sr-only">ゲーム一覧</h1>

      <div className="space-y-4 border-b border-line pb-5">
        <div className="relative">
          <svg
            className="pointer-events-none absolute top-3 left-3 size-6 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <Input
            type="search"
            value={criteria.keyword}
            onChange={(e) => updateParam("q", e.target.value || null)}
            placeholder="タイトル・コメントで検索"
            aria-label="タイトル・コメントで検索"
            className="pl-11"
          />
        </div>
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
                onClick={() => togglePlayers(n)}
                aria-pressed={criteria.players === n}
                aria-label={n === MAX_PLAYER_FILTER ? `${n}人以上` : `${n}人`}
                className={`${chipClass(criteria.players === n)} px-0 sm:w-11`}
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
                  onClick={() => toggleOwner(id)}
                  aria-pressed={criteria.ownerId === id}
                  className={`${chipClass(criteria.ownerId === id)} inline-flex max-w-full items-center gap-1.5 px-3`}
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
                aria-pressed={criteria.played === value}
                className={`${chipClass(criteria.played === value)} sm:px-4`}
                onClick={() => updateParam("played", value === null ? null : String(value))}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={() => setSearchParams(sort ? { sort } : {}, { replace: true })}
            className="text-link text-sm"
          >
            絞り込みを解除
          </button>
        )}
      </div>

      <label htmlFor="game-sort" className="mt-4 flex items-center gap-4 text-sm font-bold">
        <span className="w-20 shrink-0">並び替え</span>
        <Select
          id="game-sort"
          className="sm:max-w-64"
          value={sort ?? ""}
          onChange={(e) => updateParam("sort", e.target.value || null)}
        >
          <option value="">標準</option>
          <option value="time-asc">所要時間が短い順</option>
          <option value="time-desc">所要時間が長い順</option>
        </Select>
      </label>

      <div className="my-4 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted">
          {games && (
            <>
              <b className="text-xl text-ink">{filtered.length}</b> 件{hasActiveFilter && ` / 全${games.length}件`}
            </>
          )}
        </p>
        <Button asChild variant="solid-fill">
          <Link to="/games/new">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M12 4v16M4 12h16" />
            </svg>
            ゲームを登録
          </Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!error && !games && <p className="text-muted">読み込み中...</p>}
      {games && games.length === 0 && <p className="text-muted">まだゲームが登録されていません。</p>}
      {games && games.length > 0 && filtered.length === 0 && (
        <p className="text-muted">条件に合うゲームがありません。</p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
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
