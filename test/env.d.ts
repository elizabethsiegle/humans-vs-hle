import type { Env } from "../src/env";

// Augment the vitest-pool-workers test environment so `env` from
// "cloudflare:test" is typed with this Worker's bindings (e.g. LEADERBOARD).
declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {}
}
