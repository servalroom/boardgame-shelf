import { Link, Outlet, useLocation } from "react-router";
import { logout } from "../api";
import { useAuth } from "../auth-context";
import { Avatar } from "../components/Avatar";

export function Layout() {
  const { user, refresh } = useAuth();

  const score = useLocation().pathname.startsWith("/score");
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 px-4 md:py-2">
          <Link to="/" className="text-sm font-semibold text-slate-600">
            さーばるボドゲ部
          </Link>
          <nav aria-label="メイン" className="order-last grid w-full grid-cols-2 md:order-none md:w-auto">
            {(["ゲーム一覧", "スコアボード"] as const).map((name, i) => (
              <Link
                key={name}
                to={i ? "/score" : "/"}
                aria-current={score === Boolean(i) ? "page" : undefined}
                className="border-b-2 border-transparent px-3 py-3 text-center text-sm font-semibold text-slate-500 hover:bg-slate-50 aria-[current=page]:border-indigo-600 aria-[current=page]:text-indigo-700"
              >
                {name}
              </Link>
            ))}
          </nav>
          {user && (
            <>
              <button
                type="button"
                aria-label="アカウントメニュー"
                popoverTarget="account"
                className="grid size-12 place-items-center rounded-full hover:bg-indigo-50 focus-visible:outline-indigo-600"
              >
                <Avatar size="compact" person={user} />
              </button>
              <div
                id="account"
                popover="auto"
                className="fixed inset-auto top-12 right-[max(1rem,calc(50%_-_31rem))] m-0 w-56 max-w-[90vw] rounded-xl border border-slate-200 bg-white text-sm text-slate-900 shadow-lg md:top-14"
              >
                <p className="border-b border-slate-100 px-4 py-3 font-semibold wrap-anywhere">{user.displayName}</p>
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
                  className="min-h-11 w-full px-4 text-left text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  ログアウト
                </button>
              </div>
            </>
          )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}
