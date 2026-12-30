import { html } from "hono/html";
import type { AppContext } from "../context";

const errors = {
  400: {
    code: "OAUTH_INVALID_STATE",
    message: "ログイン情報を確認できませんでした。トップからもう一度ログインしてください。",
  },
  403: {
    code: "GUILD_MEMBERSHIP_REQUIRED",
    message: "ログインには指定のDiscordサーバーへの参加が必要です。参加後にもう一度ログインしてください。",
  },
};

export function loginError(c: AppContext, status: 400 | 403) {
  const { code, message } = errors[status];
  // 問い合わせ時に共有できる情報だけを生成し、URLやCookieは含めない。
  const diagnostics = [
    `エラーコード: ${code}`,
    `HTTPステータス: ${status}`,
    `発生日時: ${new Date().toISOString()}`,
  ].join("\n");

  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  return c.html(
    html`<!doctype html>
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>ログインできませんでした</title>
        <style>
          body { margin: 0; background: #f8fafc; color: #1e293b; font: 1rem/1.8 system-ui, sans-serif; }
          main { max-width: 26rem; margin: 9vh auto; padding: 1.5rem; }
          h1 { font-size: 1.25rem; line-height: 1.5; margin: .75rem 0; }
          p { margin: 0 0 1.5rem; }
          a { display: inline-block; padding: .65rem 1.25rem; border-radius: .5rem; background: #1e40af; color: white; text-decoration: none; }
          a:hover { background: #1e3a8a; }
          details { margin-top: 2rem; border-top: 1px solid #cbd5e1; font-size: .925rem; }
          summary, button { cursor: pointer; color: #1e40af; padding: .75rem 0; }
          pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; padding: .875rem; background: #eaf0f7; border-radius: .5rem; font: .875rem/1.9 system-ui, sans-serif; user-select: all; }
          button { background: none; border: none; font: inherit; }
          button svg { vertical-align: middle; margin-right: .4rem; }
          [role=status] { display: block; }
        </style>
      </head>
      <body>
        <main>
          <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="1.8" stroke-linecap="round">
            <circle cx="12" cy="12" r="10"/><path d="M12 7v6m0 4v.1"/>
          </svg>
          <h1>ログインできませんでした</h1>
          <p>${message}</p>
          <a href="/">トップに戻る</a>
          <details>
            <summary>診断情報</summary>
            <pre>${diagnostics}</pre>
            <button type="button" hidden>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/>
              </svg>診断情報をコピー
            </button>
            <span role="status"></span>
          </details>
        </main>
        <script>
          const button = document.querySelector("button");
          const feedback = document.querySelector("[role=status]");
          button.hidden = false;
          button.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(document.querySelector("pre").textContent);
              feedback.textContent = "コピーしました。";
            } catch {
              feedback.textContent = "コピーできませんでした。上の診断情報を選択してコピーしてください。";
            }
          });
        </script>
      </body>
    </html>`,
    status,
  );
}
