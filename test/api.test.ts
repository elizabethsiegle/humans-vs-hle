import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { QUIZ_POOL_SIZE } from "../src/questions";

interface QuizNewResponse {
  token: string;
  questions: Array<{
    id: string;
    category: string;
    question: string;
    choices: Array<{ letter: string; text: string }>;
  }>;
}

interface QuizSubmitResponse {
  score: number;
  total: number;
  questions: Array<{
    id: string;
    yourAnswer: string | null;
    correctAnswer: string;
    correct: boolean;
  }>;
  comparison: {
    modelsAverageCorrect: number;
    humanCorrect: number;
    outperformPercent: number;
  };
  resultToken: string;
}

async function fetchNewQuiz(): Promise<QuizNewResponse> {
  const res = await SELF.fetch("https://example.com/api/quiz/new");
  expect(res.status).toBe(200);
  return res.json();
}

describe("GET /api/quiz/new", () => {
  it("returns a deep survival question set without correct answers, plus a token", async () => {
    const body = await fetchNewQuiz();
    expect(body.questions).toHaveLength(QUIZ_POOL_SIZE);
    expect(body.token).toBeTruthy();
    for (const q of body.questions) {
      expect(q).not.toHaveProperty("answer");
    }
  });

  it("returns a different question set on a second call", async () => {
    const first = await fetchNewQuiz();
    const second = await fetchNewQuiz();
    expect(first.questions.map((q) => q.id)).not.toEqual(
      second.questions.map((q) => q.id)
    );
  });
});

describe("GET /api/questions", () => {
  it("returns the full quiz bank without answers, plus the benchmark total", async () => {
    const res = await SELF.fetch("https://example.com/api/questions");
    expect(res.status).toBe(200);
    const body = await res.json<{
      questions: Array<{ id: string; category: string; choices: unknown[] }>;
      benchmarkTotal: number;
    }>();
    expect(body.questions.length).toBeGreaterThanOrEqual(100);
    expect(body.benchmarkTotal).toBeGreaterThan(body.questions.length);
    for (const q of body.questions) {
      expect(q).not.toHaveProperty("answer");
      expect(q.choices.length).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("POST /api/quiz/answer", () => {
  it("returns whether a single answer is correct plus the correct letter", async () => {
    const quiz = await fetchNewQuiz();
    const q = quiz.questions[0];

    const res = await SELF.fetch("https://example.com/api/quiz/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: quiz.token, id: q.id, answer: q.choices[0].letter }),
    });
    expect(res.status).toBe(200);
    const body = await res.json<{ correct: boolean; correctAnswer: string }>();

    expect(typeof body.correct).toBe("boolean");
    expect(q.choices.map((c) => c.letter)).toContain(body.correctAnswer);
    expect(body.correct).toBe(body.correctAnswer === q.choices[0].letter);
  });

  it("rejects a malformed token", async () => {
    const res = await SELF.fetch("https://example.com/api/quiz/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "not-a-real-token", id: "x", answer: "A" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/quiz/submit", () => {
  it("grades only the questions that were answered, plus a comparison and token", async () => {
    const quiz = await fetchNewQuiz();
    // Simulate a survival run that ended after answering the first 6 questions.
    const answered = quiz.questions.slice(0, 6);
    const answers: Record<string, string> = {};
    for (const q of answered) {
      answers[q.id] = q.choices[0].letter;
    }

    const res = await SELF.fetch("https://example.com/api/quiz/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: quiz.token, answers }),
    });
    expect(res.status).toBe(200);
    const body: QuizSubmitResponse = await res.json();

    expect(body.total).toBe(6);
    expect(body.questions).toHaveLength(6);
    expect(typeof body.comparison.outperformPercent).toBe("number");
    expect(body.resultToken).toBeTruthy();
  });

  it("rejects a malformed token", async () => {
    const res = await SELF.fetch("https://example.com/api/quiz/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "not-a-real-token", answers: {} }),
    });
    expect(res.status).toBe(400);
  });
});

describe("leaderboard routes", () => {
  it("rejects a leaderboard submission with a forged result token", async () => {
    const res = await SELF.fetch("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "Cheater", resultToken: "forged.token" }),
    });
    expect(res.status).toBe(400);
  });

  it("accepts a leaderboard submission with a real result token and lists it", async () => {
    const quiz = await fetchNewQuiz();
    const answers: Record<string, string> = {};
    for (const q of quiz.questions) answers[q.id] = q.choices[0].letter;

    const submitRes = await SELF.fetch("https://example.com/api/quiz/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: quiz.token, answers }),
    });
    const submitBody: QuizSubmitResponse = await submitRes.json();

    const leaderboardRes = await SELF.fetch("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "  Grace  ", resultToken: submitBody.resultToken }),
    });
    expect(leaderboardRes.status).toBe(200);

    const listRes = await SELF.fetch("https://example.com/api/leaderboard");
    expect(listRes.status).toBe(200);
    const { entries } = await listRes.json<{
      entries: Array<{ nickname: string; score: number }>;
    }>();
    expect(entries.some((e) => e.nickname === "Grace")).toBe(true);
  });
});

describe("GET /api/share/:token.png", () => {
  it("returns a PNG for a valid result token", async () => {
    const quiz = await fetchNewQuiz();
    const answers: Record<string, string> = {};
    for (const q of quiz.questions) answers[q.id] = q.choices[0].letter;

    const submitRes = await SELF.fetch("https://example.com/api/quiz/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: quiz.token, answers }),
    });
    const submitBody: QuizSubmitResponse = await submitRes.json();

    const imageRes = await SELF.fetch(
      `https://example.com/api/share/${submitBody.resultToken}.png`
    );
    expect(imageRes.status).toBe(200);
    expect(imageRes.headers.get("content-type")).toBe("image/png");
  });

  it("rejects an invalid share token", async () => {
    const res = await SELF.fetch("https://example.com/api/share/not-a-real-token.png");
    expect(res.status).toBe(400);
  });
});
