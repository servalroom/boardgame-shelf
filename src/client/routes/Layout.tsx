import { Link, Outlet, useLocation } from "react-router";
import { logout } from "../api";
import { useAuth } from "../auth-context";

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
          <div className="flex items-center gap-3">
            <span className="hidden max-w-28 truncate text-sm text-slate-600 sm:inline">{user?.displayName}</span>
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
              className="min-h-11 text-sm text-slate-500 hover:text-indigo-700"
            >
              ログアウト
            </button>
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
