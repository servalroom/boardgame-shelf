import { SELF } from "cloudflare:test";
import { expect, it } from "vitest";
import { createUser, ORIGIN } from "../test-helpers";

it("requires a session even with an Authorization header", async () => {
  const res = await SELF.fetch(`${ORIGIN}/api/me`, {
    headers: { Authorization: "Bearer unused" },
  });
  expect(res.status).toBe(401);
});

it("checks the origin for admin sessions even with an Authorization header", async () => {
  const { cookie } = await createUser("admin-origin", "admin");
  const res = await SELF.fetch(`${ORIGIN}/api/games`, {
    method: "POST",
    headers: { Cookie: cookie, Authorization: "Bearer unused", Origin: "https://other.example" },
  });
  expect(res.status).toBe(403);
});
