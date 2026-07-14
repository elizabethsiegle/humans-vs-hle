import { describe, it, expect } from "vitest";
import {
  importAesKey,
  encryptAnswerKey,
  decryptAnswerKey,
  importHmacKey,
  signResult,
  verifyResult,
} from "../src/token";

function randomBase64Key(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes));
}

describe("answer key encryption", () => {
  it("round-trips the answer key through encrypt/decrypt", async () => {
    const key = await importAesKey(randomBase64Key());
    const data = {
      entries: [
        { id: "q1", answer: "B" },
        { id: "q2", answer: "A" },
      ],
      issuedAt: Date.now(),
    };
    const token = await encryptAnswerKey(key, data);
    const decrypted = await decryptAnswerKey(key, token);
    expect(decrypted).toEqual(data);
  });

  it("rejects a tampered token", async () => {
    const key = await importAesKey(randomBase64Key());
    const data = { entries: [{ id: "q1", answer: "B" }], issuedAt: Date.now() };
    const token = await encryptAnswerKey(key, data);
    const tampered = token.slice(0, -2) + (token.slice(-2) === "AA" ? "BB" : "AA");
    await expect(decryptAnswerKey(key, tampered)).rejects.toThrow();
  });

  it("rejects a token decrypted with the wrong key", async () => {
    const keyA = await importAesKey(randomBase64Key());
    const keyB = await importAesKey(randomBase64Key());
    const data = { entries: [{ id: "q1", answer: "B" }], issuedAt: Date.now() };
    const token = await encryptAnswerKey(keyA, data);
    await expect(decryptAnswerKey(keyB, token)).rejects.toThrow();
  });
});

describe("result token signing", () => {
  it("round-trips a signed result payload", async () => {
    const key = await importHmacKey(randomBase64Key());
    const payload = { score: 7, total: 10, outperformPercent: 12.5, issuedAt: Date.now() };
    const token = await signResult(key, payload);
    const verified = await verifyResult(key, token);
    expect(verified).toEqual(payload);
  });

  it("rejects a tampered signature", async () => {
    const key = await importHmacKey(randomBase64Key());
    const payload = { score: 7, total: 10, outperformPercent: 12.5, issuedAt: Date.now() };
    const token = await signResult(key, payload);
    const tampered = token.slice(0, -2) + (token.slice(-2) === "AA" ? "BB" : "AA");
    await expect(verifyResult(key, tampered)).rejects.toThrow();
  });

  it("rejects a token signed with a different key", async () => {
    const keyA = await importHmacKey(randomBase64Key());
    const keyB = await importHmacKey(randomBase64Key());
    const payload = { score: 7, total: 10, outperformPercent: 12.5, issuedAt: Date.now() };
    const token = await signResult(keyA, payload);
    await expect(verifyResult(keyB, token)).rejects.toThrow();
  });

  it("rejects an expired token", async () => {
    const key = await importHmacKey(randomBase64Key());
    const payload = { score: 7, total: 10, outperformPercent: 12.5, issuedAt: Date.now() - 10_000 };
    const token = await signResult(key, payload);
    await expect(verifyResult(key, token, 5_000)).rejects.toThrow();
  });
});
