import type { LeaderboardDO } from "./leaderboardDO";

export interface Env {
  ASSETS: Fetcher;
  LEADERBOARD: DurableObjectNamespace<LeaderboardDO>;
  QUIZ_TOKEN_KEY: string;
  RESULT_TOKEN_SECRET: string;
}
