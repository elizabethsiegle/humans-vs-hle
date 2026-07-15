import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    // Don't descend into nested git worktrees (e.g. .claude/worktrees/*),
    // which carry their own copies of these tests and would run twice.
    exclude: ["**/node_modules/**", "**/.claude/worktrees/**"],
    poolOptions: {
      workers: {
        // workers-og's ImageResponse uses the Cache API, which is
        // incompatible with vitest-pool-workers' per-test isolated-storage
        // teardown (it crashes trying to pop Cache storage). Disabling
        // isolated storage is Cloudflare's documented workaround:
        // https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/#isolated-storage
        // Safe here: DO/leaderboard tests use unique instance names and
        // tolerant assertions, so they don't rely on per-test resets.
        isolatedStorage: false,
        wrangler: { configPath: "./wrangler.jsonc" },
      },
    },
  },
});
