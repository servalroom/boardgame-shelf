import { html } from "hono/html";
import type { AppContext } from "../context";
import { createSession, deleteSession, upsertUserFromDiscordLogin } from "../db";
import {
  buildAuthorizeUrl,
  DiscordApiError,
  discordAvatarUrl,
  exchangeCodeForToken,
  fetchCurrentUser,
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  isGuildMember,
} from "./discord";
import {
  clearOAuthStateCookie,
  clearSessionCookie,
  generateSessionId,
  getOAuthStateCookie,
  getSessionId,
  hashSessionId,
  sessionExpiresAt,
  setOAuthStateCookie,
  setSessionCookie,
} from "./session";

function redirectUri(c: AppContext): string {
  return new URL("/auth/callback", c.req.url).toString();
}

export async function login(c: AppContext) {
  const state = generateState();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  setOAuthStateCookie(c, { state, codeVerifier });

  const url = buildAuthorizeUrl({
    clientId: c.env.DISCORD_CLIENT_ID,
    redirectUri: redirectUri(c),
    state,
    codeChallenge,
  });
  return c.redirect(url);
}

function loginError(c: AppContext, status: 400 | 403) {
  const message =
    status === 400
      ? "ログイン情報を確認できませんでした。トップからもう一度ログインしてください。"
      : "ログインには指定のDiscordサーバーへの参加が必要です。参加後にもう一度ログインしてください。";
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
          main { max-width: 26rem; margin: 12vh auto; padding: 1.5rem; }
          h1 { font-size: 1.25rem; }
          a { display: inline-block; padding: .65rem 1.25rem; border-radius: .5rem; background: #1e40af; color: white; }
        </style>
      </head>
      <body>
        <main>
          <h1>ログインできませんでした</h1>
          <p>${message}</p>
          <a href="/">トップに戻る</a>
        </main>
      </body>
    </html>`,
    status,
  );
}

export async function callback(c: AppContext) {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const saved = getOAuthStateCookie(c);
  clearOAuthStateCookie(c);

  if (!code || !state || !saved || saved.state !== state) {
    return loginError(c, 400);
  }

  let discordUser: Awaited<ReturnType<typeof fetchCurrentUser>>;
  try {
    const accessToken = await exchangeCodeForToken({
      clientId: c.env.DISCORD_CLIENT_ID,
      clientSecret: c.env.DISCORD_CLIENT_SECRET,
      redirectUri: redirectUri(c),
      code,
      codeVerifier: saved.codeVerifier,
    });

    const isMember = await isGuildMember(accessToken, c.env.DISCORD_ALLOWED_GUILD_ID);
    if (!isMember) {
      return loginError(c, 403);
    }
    discordUser = await fetchCurrentUser(accessToken);
  } catch (err) {
    if (err instanceof DiscordApiError) {
      console.error(err);
      return c.redirect("/?error=login_failed");
    }
    throw err;
  }

  const adminIds = c.env.DISCORD_ADMIN_IDS.split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const now = Math.floor(Date.now() / 1000);

  const user = await upsertUserFromDiscordLogin(
    c.env.DB,
    {
      id: discordUser.id,
      username: discordUser.username,
      displayName: discordUser.global_name ?? discordUser.username,
      avatarUrl: discordAvatarUrl(discordUser),
      initialRole: adminIds.includes(discordUser.id) ? "admin" : "member",
    },
    now,
  );

  const sessionId = generateSessionId();
  const idHash = await hashSessionId(sessionId);
  await createSession(c.env.DB, { idHash, userId: user.id, expiresAt: sessionExpiresAt(now) }, now);
  setSessionCookie(c, sessionId);

  return c.redirect("/");
}

export async function logout(c: AppContext) {
  const sessionId = getSessionId(c);
  if (sessionId) {
    await deleteSession(c.env.DB, await hashSessionId(sessionId));
  }
  clearSessionCookie(c);
  return c.body(null, 204);
}
