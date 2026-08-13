import { describe, it, expect } from "vitest";
import { gradeQuiz, simulateModelComparison } from "../src/quiz";
import type { Question, ModelConfig } from "../src/types";

const QUESTIONS: Question[] = [
  {
    id: "q1",
    category: "Math",
    question: "2+2?",
    choices: [
      { letter: "A", text: "3" },
      { letter: "B", text: "4" },
    ],
  },
  {
    id: "q2",
    category: "Physics",
    question: "Speed of light approx?",
    choices: [
      { letter: "A", text: "3e8 m/s" },
      { letter: "B", text: "3e5 m/s" },
    ],
  },
];

const CORRECT_ANSWERS = { q1: "B", q2: "A" };

describe("gradeQuiz", () => {
  it("scores correct and incorrect answers", () => {
    const result = gradeQuiz(QUESTIONS, CORRECT_ANSWERS, { q1: "B", q2: "B" });
    expect(result.total).toBe(2);
    expect(result.score).toBe(1);
    expect(result.questions[0]).toMatchObject({
      id: "q1",
      yourAnswer: "B",
      correctAnswer: "B",
      correct: true,
    });
    expect(result.questions[1]).toMatchObject({
      id: "q2",
      yourAnswer: "B",
      correctAnswer: "A",
      correct: false,
    });
  });

  it("treats a missing answer as null and incorrect", () => {
    const result = gradeQuiz(QUESTIONS, CORRECT_ANSWERS, { q1: "B" });
    expect(result.questions[1].yourAnswer).toBeNull();
    expect(result.questions[1].correct).toBe(false);
  });
});

describe("simulateModelComparison", () => {
  const models: ModelConfig[] = [
    { name: "AlwaysRight", accuracy: 1, source: "test", asOf: "test" },
    { name: "AlwaysWrong", accuracy: 0, source: "test", asOf: "test" },
  ];

  it("computes the average model correct-rate and the outperform gap", () => {
    // Expected correct = accuracy × total, so accuracy=1 → 10 and accuracy=0 → 0.
    const result = simulateModelComparison(10, 5, models);
    expect(result.modelsAverageCorrect).toBe(5); // (10 + 0) / 2
    expect(result.humanCorrect).toBe(5);
    expect(result.outperformPercent).toBe(0); // (5 - 5) / 10 * 100
  });

  it("produces a positive outperform percent when models beat the human", () => {
    const result = simulateModelComparison(10, 0, models);
    expect(result.outperformPercent).toBeCloseTo(50); // (5 - 0) / 10 * 100
  });

  it("produces a negative outperform percent when the human beats the models", () => {
    const result = simulateModelComparison(10, 10, models);
    expect(result.outperformPercent).toBeCloseTo(-50); // (5 - 10) / 10 * 100
  });

  it("is deterministic — identical inputs yield identical output", () => {
    expect(simulateModelComparison(10, 4)).toEqual(simulateModelComparison(10, 4));
  });
});
