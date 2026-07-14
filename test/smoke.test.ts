import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("Worker smoke test", () => {
  it("serves the root path via the ASSETS binding", async () => {
    const res = await SELF.fetch("https://example.com/");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Humans vs LLMs");
  });
});
