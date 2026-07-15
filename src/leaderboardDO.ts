import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

export interface LeaderboardEntry {
  nickname: string;
  score: number;
  total: number;
  date: string;
}

export class LeaderboardDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nickname TEXT NOT NULL,
          score INTEGER NOT NULL,
          total INTEGER NOT NULL,
          date TEXT NOT NULL
        )
      `);
    });
  }

  async submit(nickname: string, score: number, total: number, date: string): Promise<void> {
    this.ctx.storage.sql.exec(
      "INSERT INTO entries (nickname, score, total, date) VALUES (?, ?, ?, ?)",
      nickname,
      score,
      total,
      date
    );
  }

  async top(limit: number): Promise<LeaderboardEntry[]> {
    // Rank by most correct, then fewest questions taken to get there (a more
    // efficient run beats a longer one at the same score), then earliest.
    return this.ctx.storage.sql
      .exec<Record<string, SqlStorageValue>>(
        "SELECT nickname, score, total, date FROM entries ORDER BY score DESC, total ASC, date ASC LIMIT ?",
        limit
      )
      .toArray() as unknown as LeaderboardEntry[];
  }
}
