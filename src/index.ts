import { Hono } from "hono";
import type { Env } from "./env";

export { LeaderboardDO } from "./leaderboardDO";

export const app = new Hono<{ Bindings: Env }>();

app.get("*", async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
