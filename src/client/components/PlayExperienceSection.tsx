import { useState } from "react";
import type { GameDetail, PlayExperience } from "../../shared/types";
import { ApiError, getGame, setGamePlayed } from "../api";
import { Avatar } from "./Avatar";
import { Button } from "./dads/Button";

export function PlayExperienceSection({ game }: { game: GameDetail }) {
  const [{ playedByMe, playedMembers, hasPlayHistory }, setExperience] = useState<PlayExperience>(game);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    setSaving(true);
    setFailed(false);
    try {
      setExperience(await setGamePlayed(game.id, !playedByMe));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const latest = await getGame(game.id).catch(() => null);
        if (latest) {
          setExperience(latest);
          return;
        }
      }
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-6 border-t border-line pt-5">
      <h2 className="text-lg font-bold">プレイ経験</h2>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2">
        <span>自分のプレイ経験</span>
        {hasPlayHistory ? (
          <span className="font-bold text-action">✓ プレイ済み</span>
        ) : (
          <Button
            type="button"
            variant={playedByMe ? "solid-fill" : "outline"}
            aria-label={playedByMe ? "プレイ済みを解除" : "未プレイからプレイ済みに変更"}
            disabled={saving}
            onClick={toggle}
          >
            {saving ? "保存中…" : playedByMe ? "✓ プレイ済み" : "未プレイ"}
          </Button>
        )}
      </div>
      {hasPlayHistory && (
        <p role="status" className="text-sm text-muted">
          対戦履歴があるため、未プレイには変更できません。
        </p>
      )}
      {failed && (
        <p role="alert" className="text-danger">
          保存できませんでした。もう一度お試しください。
        </p>
      )}
      <h3 aria-live="polite" className="mt-4 font-bold">
        プレイ済みのメンバー（{playedMembers.length}人）
      </h3>
      {playedMembers.length === 0 ? (
        <p className="mt-2 text-sm text-muted">まだプレイ済みのメンバーはいません。</p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {playedMembers.map((member) => (
            <li key={member.id} className="flex min-w-0 items-center gap-2">
              <Avatar person={member} size="compact" />
              <span className="wrap-anywhere">{member.displayName}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
