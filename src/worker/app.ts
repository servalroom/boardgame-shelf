import { Hono } from "hono";
import { requireAuth, requireSameOrigin, type Variables } from "./auth/middleware";
import { callback, login, logout } from "./auth/routes";
import { handleDiscordInteraction } from "./discord/interactions";
import type { Bindings } from "./env";
import { createGame, deleteGame, getGame, listGames, listUsers, patchGame, updatePlayed } from "./routes/games";
import { serveImage } from "./routes/img";
import { layouts } from "./routes/layouts";
import { me } from "./routes/me";
import { deletePhoto, uploadGamePhoto } from "./routes/photos";
import { scoreboard } from "./scoreboard/routes";

export const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "internal error" }, 500);
});

app.get("/api/health", (c) => c.text("ok"));
app.route("/api/score", scoreboard);
app.route("/api/layouts/v1", layouts);

app.get("/auth/login", login);
app.get("/auth/callback", callback);
app.post("/auth/logout", requireAuth, requireSameOrigin, logout);

app.get("/api/me", requireAuth, me);

app.get("/api/users", requireAuth, listUsers);

app.get("/api/games", requireAuth, listGames);
app.post("/api/games", requireAuth, requireSameOrigin, createGame);
app.get("/api/games/:id", requireAuth, getGame);
app.put("/api/games/:id/played", requireAuth, requireSameOrigin, updatePlayed);
app.delete("/api/games/:id/played", requireAuth, requireSameOrigin, updatePlayed);
app.patch("/api/games/:id", requireAuth, requireSameOrigin, patchGame);
app.delete("/api/games/:id", requireAuth, requireSameOrigin, deleteGame);

app.post("/api/games/:id/photos", requireAuth, requireSameOrigin, uploadGamePhoto);
app.delete("/api/photos/:id", requireAuth, requireSameOrigin, deletePhoto);

app.post("/discord/interactions", handleDiscordInteraction);

app.all("/api/*", (c) => c.json({ error: "not found" }, 404));
app.all("/auth/*", (c) => c.json({ error: "not found" }, 404));
app.all("/discord/*", (c) => c.json({ error: "not found" }, 404));

app.get("/img/*", serveImage);

app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));
