import { Hono } from "hono";
import type { Env } from "./env";
import {
  HLE_BENCHMARK_TOTAL,
  QUIZ_POOL_SIZE,
  getAllQuestions,
  getQuestionsById,
  pickQuizQuestions,
  stripAnswers,
} from "./questions";
import { gradeQuiz, simulateModelComparison } from "./quiz";
import {
  decryptAnswerKey,
  encryptAnswerKey,
  importAesKey,
  importHmacKey,
  signResult,
  verifyResult,
  type QuizAnswerKey,
} from "./token";
import { renderShareImage } from "./shareImage";

export { LeaderboardDO } from "./leaderboardDO";

export const app = new Hono<{ Bindings: Env }>();

const NICKNAME_MAX_LENGTH = 20;
const SHARE_TOKEN_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

app.get("/api/quiz/new", async (c) => {
  const questions = pickQuizQuestions(Math.random, undefined, QUIZ_POOL_SIZE);
  const key = await importAesKey(c.env.QUIZ_TOKEN_KEY);
  const answerKey: QuizAnswerKey = {
    entries: questions.map((q) => ({ id: q.id, answer: q.answer })),
    issuedAt: Date.now(),
  };
  const token = await encryptAnswerKey(key, answerKey);
  return c.json({ token, questions: stripAnswers(questions) });
});

// Grades a single answer for immediate feedback in the one-question-at-a-time
// flow. The correct answer for a question is only revealed here, after the
// player has committed their own answer to it.
app.post("/api/quiz/answer", async (c) => {
  const body = await c.req.json<{ token: string; id: string; answer: string }>();
  const key = await importAesKey(c.env.QUIZ_TOKEN_KEY);

  let answerKey: QuizAnswerKey;
  try {
    answerKey = await decryptAnswerKey(key, body.token);
  } catch {
    return c.json({ error: "Invalid or expired quiz token" }, 400);
  }

  const entry = answerKey.entries.find((e) => e.id === body.id);
  if (!entry) return c.json({ error: "Unknown question" }, 400);

  return c.json({
    correct: body.answer === entry.answer,
    correctAnswer: entry.answer,
  });
});

// Full quiz question bank (answers stripped) for the public browse page,
// plus the benchmark total so the page can frame "140 of 2500".
app.get("/api/questions", (c) => {
  return c.json({
    questions: getAllQuestions(),
    benchmarkTotal: HLE_BENCHMARK_TOTAL,
  });
});

app.post("/api/quiz/submit", async (c) => {
  const body = await c.req.json<{ token: string; answers: Record<string, string> }>();
  const key = await importAesKey(c.env.QUIZ_TOKEN_KEY);

  let answerKey: QuizAnswerKey;
  try {
    answerKey = await decryptAnswerKey(key, body.token);
  } catch {
    return c.json({ error: "Invalid or expired quiz token" }, 400);
  }

  const correctAnswers = Object.fromEntries(answerKey.entries.map((e) => [e.id, e.answer]));
  const userAnswers = body.answers ?? {};
  // Grade only the questions the player actually reached, re-checking against
  // the server-held answer key so the final score can't be forged by tampering
  // with client-side tallies.
  const answeredIds = answerKey.entries
    .map((e) => e.id)
    .filter((id) => id in userAnswers);
  const questions = getQuestionsById(answeredIds);
  const graded = gradeQuiz(questions, correctAnswers, userAnswers);
  const comparison = simulateModelComparison(graded.total, graded.score);

  const hmacKey = await importHmacKey(c.env.RESULT_TOKEN_SECRET);
  const resultToken = await signResult(hmacKey, {
    score: graded.score,
    total: graded.total,
    outperformPercent: comparison.outperformPercent,
    issuedAt: Date.now(),
  });

  return c.json({ ...graded, comparison, resultToken });
});

app.post("/api/leaderboard", async (c) => {
  const body = await c.req.json<{ nickname: string; resultToken: string }>();
  const hmacKey = await importHmacKey(c.env.RESULT_TOKEN_SECRET);

  let payload;
  try {
    payload = await verifyResult(hmacKey, body.resultToken);
  } catch {
    return c.json({ error: "Invalid or expired result token" }, 400);
  }

  const nickname = (body.nickname ?? "").trim().slice(0, NICKNAME_MAX_LENGTH) || "Anonymous";
  const stub = c.env.LEADERBOARD.getByName("global");
  await stub.submit(nickname, payload.score, payload.total, new Date().toISOString());
  return c.json({ ok: true });
});

app.get("/api/leaderboard", async (c) => {
  const stub = c.env.LEADERBOARD.getByName("global");
  const entries = await stub.top(50);
  return c.json({ entries });
});

app.get("/api/share/:token", async (c) => {
  const raw = c.req.param("token").replace(/\.png$/, "");
  const hmacKey = await importHmacKey(c.env.RESULT_TOKEN_SECRET);

  let payload;
  try {
    payload = await verifyResult(hmacKey, raw, SHARE_TOKEN_MAX_AGE_MS);
  } catch {
    return c.text("Invalid or expired share link", 400);
  }

  return renderShareImage({
    score: payload.score,
    total: payload.total,
    outperformPercent: payload.outperformPercent,
  });
});

app.get("/", async (c) => {
  const resultToken = c.req.query("r");
  const assetResponse = await c.env.ASSETS.fetch(c.req.raw);
  if (!resultToken) return assetResponse;

  const hmacKey = await importHmacKey(c.env.RESULT_TOKEN_SECRET);
  let payload;
  try {
    payload = await verifyResult(hmacKey, resultToken, SHARE_TOKEN_MAX_AGE_MS);
  } catch {
    return assetResponse;
  }

  const imageUrl = new URL(`/api/share/${resultToken}.png`, c.req.url).toString();
  const title = `I scored ${payload.score}/${payload.total} on Humanity's Last Exam`;

  return new HTMLRewriter()
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", imageUrl);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", title);
      },
    })
    .transform(assetResponse);
});

// Catch-all: serves every other static asset (styles.css, app.js, etc.).
// Must stay registered last — every /api/* route and the exact "/" route
// above take precedence over this wildcard.
app.get("*", async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
