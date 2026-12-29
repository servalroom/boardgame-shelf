import { useRef, useState } from "react";
import { Link, Outlet, useLocation, useSearchParams } from "react-router";
import { logout } from "../api";
import { useAuth } from "../auth-context";
import { Avatar } from "../components/Avatar";
import { BottomSheet } from "../components/BottomSheet";
import { Die } from "../components/Die";
import { Button } from "../components/dads/Button";
import { Input } from "../components/dads/Input";
import { GameListLink } from "../components/GameListLink";

const tabClass =
  "border-b-4 border-transparent px-1 py-3 sm:px-4 text-center text-base font-bold text-muted hover:bg-tint aria-[current=page]:border-action aria-[current=page]:text-action";

export function Layout() {
  const { user, refresh } = useAuth();

  const { pathname } = useLocation();
  const score = pathname.startsWith("/score");
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 px-4 md:grid md:grid-cols-[1fr_auto_1fr]">
          <Link to="/" className="flex items-center gap-2 text-base font-bold text-ink">
            <Die className="size-6 text-action" />
            さーばるボドゲ部
          </Link>
          <nav aria-label="メイン" className="order-last grid w-full grid-cols-2 md:order-none md:w-auto">
            <GameListLink aria-current={!score ? "page" : undefined} className={tabClass}>
              ゲーム一覧
            </GameListLink>
            <Link to="/score" aria-current={score ? "page" : undefined} className={tabClass}>
              スコアボード
            </Link>
          </nav>
          {user && (
            <div className="flex items-center justify-self-end">
              {pathname === "/" && <GameSearch />}
              <button
                type="button"
                aria-label="アカウントメニュー"
                popoverTarget="account"
                className="grid size-12 place-items-center justify-self-end rounded-full hover:bg-tint"
              >
                <Avatar size="compact" person={user} />
              </button>
              <div
                id="account"
                popover="auto"
                className="fixed inset-auto top-12 right-[max(1rem,calc(50%_-_27rem))] m-0 w-56 max-w-[90vw] rounded-lg border border-line bg-white text-sm text-ink shadow-lg md:top-14"
              >
                <p className="border-b border-line px-4 py-3 font-bold wrap-anywhere">{user.displayName}</p>
                <button
                  type="button"
                  onClick={() => {
                    logout()
                      .then(refresh)
                      .catch((error: unknown) => {
                        console.error(error);
                        window.alert("ログアウトに失敗しました。もう一度お試しください。");
                      });
                  }}
                  className="min-h-11 w-full px-4 text-left text-muted hover:bg-tint hover:text-action"
                >
                  ログアウト
                </button>
              </div>
            </div>
          )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}

function GameSearch() {
  const [params, setParams] = useSearchParams();
  const [keyword, setKeyword] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label="ゲームを検索"
        aria-haspopup="dialog"
        className="grid size-11 place-items-center rounded-full text-action hover:bg-tint"
        onClick={() => {
          setKeyword(params.get("q") ?? "");
          dialog.current?.showModal();
          input.current?.focus();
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
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
      </button>
      <BottomSheet
        dialog={dialog}
        title="ゲームを検索"
        onApply={() => {
          const next = new URLSearchParams(params);
          if (keyword.trim()) next.set("q", keyword.trim());
          else next.delete("q");
          setParams(next, { replace: true });
        }}
      >
        <Input
          ref={input}
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="タイトル・コメントで検索"
          aria-label="タイトル・コメントで検索"
        />
        <Button type="submit" variant="solid-fill" className="w-full">
          検索
        </Button>
      </BottomSheet>
    </>
  );
}
