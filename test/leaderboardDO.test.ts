import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("LeaderboardDO", () => {
  it("returns submitted entries via top(), ordered by score desc", async () => {
    const stub = env.LEADERBOARD.getByName("test-leaderboard-1");
    await stub.submit("Alice", 6, 10, "2026-07-14T00:00:00.000Z");
    await stub.submit("Bob", 9, 10, "2026-07-14T00:00:01.000Z");
    await stub.submit("Carol", 3, 10, "2026-07-14T00:00:02.000Z");

    const top = await stub.top(50);
    expect(top.map((e) => e.nickname)).toEqual(["Bob", "Alice", "Carol"]);
  });

  it("breaks ties by earliest date first", async () => {
    const stub = env.LEADERBOARD.getByName("test-leaderboard-2");
    await stub.submit("Later", 8, 10, "2026-07-14T12:00:00.000Z");
    await stub.submit("Earlier", 8, 10, "2026-07-14T01:00:00.000Z");

    const top = await stub.top(50);
    expect(top.map((e) => e.nickname)).toEqual(["Earlier", "Later"]);
  });

  it("respects the limit argument", async () => {
    const stub = env.LEADERBOARD.getByName("test-leaderboard-3");
    for (let i = 0; i < 5; i++) {
      await stub.submit(`Player${i}`, i, 10, `2026-07-14T00:00:0${i}.000Z`);
    }
    const top = await stub.top(2);
    expect(top).toHaveLength(2);
  });

  it("isolates different named instances", async () => {
    const stubA = env.LEADERBOARD.getByName("isolated-a");
    const stubB = env.LEADERBOARD.getByName("isolated-b");
    await stubA.submit("OnlyInA", 5, 10, "2026-07-14T00:00:00.000Z");
    expect(await stubB.top(50)).toHaveLength(0);
  });
});
