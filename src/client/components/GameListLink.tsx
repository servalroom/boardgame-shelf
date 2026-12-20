import type { ComponentProps } from "react";
import { Link, useLocation, useNavigate } from "react-router";

// 一覧から詳細を開いた場合だけ、絞り込みとスクロール位置を持つ履歴へ戻る。
export function GameListLink(props: Omit<ComponentProps<typeof Link>, "to" | "onClick">) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const onList = pathname === "/";
  if (!onList && state?.from !== "game-list") return <Link {...props} to="/" />;

  return (
    <Link
      {...props}
      to={{ pathname: "/", search: onList ? search : state.search }}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (onList) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
        } else {
          navigate(-1);
        }
      }}
    />
  );
}
