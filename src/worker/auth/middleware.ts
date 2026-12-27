import type { Context, Next } from "hono";
import type { User } from "../../shared/types";
import { extendSessionExpiry, getSessionUser } from "../db";
import type { Bindings } from "../env";
import { getSessionId, hashSessionId, sessionExpiresAt, setSessionCookie, shouldExtendSession } from "./session";

export type Variables = {
  user: User;
};

type AuthContext = Context<{ Bindings: Bindings; Variables: Variables }>;

export async function requireAuth(c: AuthContext, next: Next) {
  const sessionId = getSessionId(c);
  if (!sessionId) {
    return c.json({ error: "unauthorized" }, 401);
  }
  const idHash = await hashSessionId(sessionId);
  const now = Math.floor(Date.now() / 1000);
  const session = await getSessionUser(c.env.DB, idHash, now);
  if (!session) {
    return c.json({ error: "unauthorized" }, 401);
  }
  if (shouldExtendSession(session.expiresAt, now)) {
    const newExpiresAt = sessionExpiresAt(now);
    await extendSessionExpiry(c.env.DB, idHash, newExpiresAt);
    setSessionCookie(c, sessionId);
  }
  c.set("user", session.user);
  return next();
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// 更新系(POST/PUT/PATCH/DELETE)でOriginヘッダの一致を要求する。
export function requireSameOrigin(c: AuthContext, next: Next) {
  if (!MUTATING_METHODS.has(c.req.method)) {
    return next();
  }
  const origin = c.req.header("Origin");
  if (origin !== new URL(c.req.url).origin) {
    return c.json({ error: "forbidden" }, 403);
  }
  return next();
}
