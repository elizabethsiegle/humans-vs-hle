export interface QuizAnswerKey {
  entries: Array<{ id: string; answer: string }>;
  issuedAt: number;
}

export interface ResultPayload {
  score: number;
  total: number;
  outperformPercent: number;
  issuedAt: number;
}

function toBase64Url(bytes: Uint8Array): string {
  const binary = String.fromCharCode(...bytes);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export async function importAesKey(base64Key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", fromBase64(base64Key), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptAnswerKey(
  key: CryptoKey,
  data: QuizAnswerKey
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptAnswerKey(
  key: CryptoKey,
  token: string
): Promise<QuizAnswerKey> {
  const [ivPart, dataPart] = token.split(".");
  if (!ivPart || !dataPart) throw new Error("Malformed answer key token");
  const iv = fromBase64Url(ivPart);
  const ciphertext = fromBase64Url(dataPart);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext));
}

export async function importHmacKey(base64Key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    fromBase64(base64Key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signResult(
  key: CryptoKey,
  payload: ResultPayload
): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyResult(
  key: CryptoKey,
  token: string,
  maxAgeMs = 1000 * 60 * 60
): Promise<ResultPayload> {
  const [body, signature] = token.split(".");
  if (!body || !signature) throw new Error("Malformed result token");
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    fromBase64Url(signature),
    new TextEncoder().encode(body)
  );
  if (!valid) throw new Error("Invalid result token signature");
  const payload: ResultPayload = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
  if (Date.now() - payload.issuedAt > maxAgeMs) throw new Error("Result token expired");
  return payload;
}
