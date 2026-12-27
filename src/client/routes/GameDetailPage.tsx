import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { canEditGame } from "../../shared/authz";
import type { GameDetail } from "../../shared/types";
import { deleteGame, errorMessage, getGame } from "../api";
import { useAuth } from "../auth-context";
import { bgaUrl } from "../bga";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/dads/Button";
import { GameListLink } from "../components/GameListLink";
import { PhotoViewer } from "../components/PhotoViewer";
import { PlayExperienceSection } from "../components/PlayExperienceSection";
import { playersLabel, playTimeLabel } from "../game-format";
import { TableChoices } from "../scoreboard/Home";

export function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [game, setGame] = useState<GameDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!id) {
      return;
    }
    setActionError(null);
    setError(null);
    setGame(undefined);
    let cancelled = false;
    getGame(id)
      .then((fetchedGame) => {
        if (!cancelled) setGame(fetchedGame);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, "取得に失敗しました"));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <p role="alert" className="text-danger">
          {error}
        </p>
      </main>
    );
  }

  if (game === undefined) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <p className="text-muted">読み込み中...</p>
      </main>
    );
  }

  if (game === null || !id) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <p className="text-muted">ゲームが見つかりませんでした。</p>
        <GameListLink className="text-link">一覧に戻る</GameListLink>
      </main>
    );
  }

  const canEdit = canEditGame(game, user);
  const time = playTimeLabel(game);

  return (
    <main className="mx-auto max-w-2xl p-4">
      <GameListLink className="text-sm text-link">← 一覧に戻る</GameListLink>

      <h1 className="mt-2 text-2xl font-bold text-ink">{game.title}</h1>
      <div className="my-3 flex flex-wrap gap-3 text-sm font-medium text-action">
        {game.status === "available" && (
          <>
            <Button
              variant="solid-fill"
              type="button"
              onClick={() => {
                setChoosing(true);
                dialog.current?.showModal();
              }}
            >
              このゲームで遊ぶ
            </Button>
            <dialog
              ref={dialog}
              aria-label="遊ぶ卓を選ぶ"
              onClose={() => setChoosing(false)}
              className="fixed inset-x-0 bottom-0 top-auto mx-auto w-full max-w-md rounded-t-2xl bg-white p-5 text-ink backdrop:bg-slate-950/50 sm:inset-y-0 sm:my-auto sm:rounded-lg"
            >
              {choosing && <TableChoices game={game} />}
              <Button variant="outline" className="mt-3 w-full" type="button" onClick={() => dialog.current?.close()}>
                キャンセル
              </Button>
            </dialog>
          </>
        )}
        <Link state={{ from: "game" }} className="text-link py-3" to={`/score/results?game=${game.id}`}>
          このゲームの対戦履歴 →
        </Link>
      </div>

      {game.photos.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto p-2">
          {game.photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setViewerIndex(i)}
              aria-label={`${i + 1}枚目の写真を拡大表示`}
              className="block shrink-0"
            >
              <img src={photo.url} alt="" className="h-32 w-32 rounded-lg border border-line object-cover" />
            </button>
          ))}
        </div>
      )}

      <dl className="mt-6 divide-y divide-line border-y border-line [&>div]:py-3 [&_dt]:font-bold [&_dd]:min-w-0 [&_dd]:wrap-anywhere">
        <div className="flex gap-2">
          <dt className="w-24 shrink-0 text-ink">人数</dt>
          <dd className="text-ink">{playersLabel(game)}</dd>
        </div>
        {time && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">プレイ時間</dt>
            <dd className="text-ink">{time}</dd>
          </div>
        )}
        {game.note && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">コメント</dt>
            <dd className="whitespace-pre-wrap text-ink">{game.note}</dd>
          </div>
        )}
        {game.bggId !== null && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">BGG</dt>
            <dd className="text-ink">
              <a
                href={`https://boardgamegeek.com/boardgame/${game.bggId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-link"
              >
                #{game.bggId}
              </a>
            </dd>
          </div>
        )}
        {game.bgaSlug !== null && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">BGA</dt>
            <dd className="text-ink">
              <a href={bgaUrl(game.bgaSlug)} target="_blank" rel="noopener noreferrer" className="text-link">
                {game.bgaSlug}
              </a>
            </dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="w-24 shrink-0 text-ink">所有者</dt>
          <dd className="flex min-w-0 items-center gap-1.5 text-ink">
            <Avatar size="small" person={{ displayName: game.ownerName, avatarUrl: game.ownerAvatarUrl }} />
            <span className="wrap-anywhere">
              {game.ownerId === user?.id ? `自分(${game.ownerName})` : game.ownerName}
            </span>
          </dd>
        </div>
        {game.registeredByName && game.registeredById !== game.ownerId && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">登録者</dt>
            <dd className="text-ink">
              {game.registeredById === user?.id ? `自分(${game.registeredByName})` : game.registeredByName}
            </dd>
          </div>
        )}
        {game.status === "retired" && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-ink">状態</dt>
            <dd className="text-ink">整理済み</dd>
          </div>
        )}
      </dl>

      <PlayExperienceSection key={game.id} game={game} />

      {canEdit && (
        <div className="mt-6 flex gap-2">
          <Button asChild variant="outline" className="flex-1">
            <Link to={`/games/${game.id}/edit`}>編集</Link>
          </Button>
          <Button
            variant="danger"
            type="button"
            onClick={() => {
              if (!window.confirm(`「${game.title}」を削除しますか？`)) {
                return;
              }
              setActionError(null);
              deleteGame(game.id)
                .then(() => navigate("/"))
                .catch((err: unknown) => setActionError(errorMessage(err, "削除に失敗しました")));
            }}
            className="flex-1"
          >
            削除
          </Button>
        </div>
      )}
      {actionError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {actionError}
        </p>
      )}

      <PhotoViewer
        photos={game.photos}
        index={viewerIndex}
        onClose={() => setViewerIndex(null)}
        onIndexChange={setViewerIndex}
      />
    </main>
  );
}
