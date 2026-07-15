import { describe, it, expect } from "vitest";
import questions from "../src/questions.json";

const EXPECTED_CATEGORIES = [
  "Math",
  "Biology/Medicine",
  "Computer Science/AI",
  "Physics",
  "Chemistry",
  "Engineering",
  "Humanities/Social Science",
  "Other",
];

describe("questions.json", () => {
  it("has at least 100 questions", () => {
    expect(questions.length).toBeGreaterThanOrEqual(100);
  });

  it("covers all 8 HLE categories with at least 5 questions each", () => {
    const counts = new Map<string, number>();
    for (const q of questions as Array<{ category: string }>) {
      counts.set(q.category, (counts.get(q.category) ?? 0) + 1);
    }
    for (const category of EXPECTED_CATEGORIES) {
      expect(counts.get(category) ?? 0).toBeGreaterThanOrEqual(5);
    }
  });

  it("gives every question 4-6 choices and a valid answer letter", () => {
    for (const q of questions as Array<{
      choices: Array<{ letter: string; text: string }>;
      answer: string;
    }>) {
      expect(q.choices.length).toBeGreaterThanOrEqual(4);
      expect(q.choices.length).toBeLessThanOrEqual(6);
      const letters = q.choices.map((c) => c.letter);
      expect(letters).toContain(q.answer);
      expect(new Set(letters).size).toBe(letters.length);
    }
  });

  it("has unique question ids", () => {
    const ids = (questions as Array<{ id: string }>).map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("contains no raw markup that the page can't render", () => {
    // The frontend renders text verbatim (no LaTeX/Markdown engine), so any
    // source markup would show up as literal characters.
    const MARKUP = /\\[a-zA-Z]+|\\[()[\]]|\$|[\^_~]\{|```|(?<!\w)\*[^\s*][^*]*\*(?!\w)/;
    for (const q of questions as Array<{
      question: string;
      choices: Array<{ text: string }>;
    }>) {
      expect(MARKUP.test(q.question)).toBe(false);
      for (const choice of q.choices) {
        expect(MARKUP.test(choice.text)).toBe(false);
      }
    }
  });
});
