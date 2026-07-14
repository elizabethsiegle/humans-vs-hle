import { describe, it, expect } from "vitest";
import { renderShareImage } from "../src/shareImage";

describe("renderShareImage", () => {
  it("returns a PNG image response", () => {
    const res = renderShareImage({
      nickname: "Ada",
      score: 6,
      total: 10,
      outperformPercent: 23.4,
    });
    expect(res.headers.get("content-type")).toBe("image/png");
  });

  it("works without a nickname", () => {
    const res = renderShareImage({ score: 3, total: 10, outperformPercent: -5 });
    expect(res.headers.get("content-type")).toBe("image/png");
  });
});
