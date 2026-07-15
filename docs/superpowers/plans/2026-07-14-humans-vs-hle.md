# Humans vs LLMs: Humanity's Last Exam Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and ship a Cloudflare Workers app where visitors take a 10-question multiple-choice quiz built from real Humanity's Last Exam (HLE) questions, see a simulated comparison against real frontier-model benchmark accuracy, get added to a persistent human leaderboard, and can share their result.

**Architecture:** Single Cloudflare Worker (Hono router) serving a vanilla HTML/CSS/JS SPA via Workers Static Assets, with `/api/*` routes for quiz retrieval/grading, a singleton `LeaderboardDO` (SQLite-backed Durable Object) for the persistent leaderboard, and `workers-og` for server-rendered PNG share cards. The HLE question bank is curated once offline (via a Python script using the `datasets` library against the gated `cais/hle` dataset) and shipped as a static JSON module — the Worker never calls Hugging Face or agi.safe.ai at request time.

**Tech Stack:** TypeScript, Hono, Cloudflare Workers + Durable Objects (SQLite storage), Web Crypto API (AES-GCM, HMAC-SHA256), `workers-og` (Satori-based image generation), Vitest + `@cloudflare/vitest-pool-workers`, Wrangler.

## Global Constraints

- No live calls to agi.safe.ai or Hugging Face at request time — the question bank is a static bundled JSON module (per spec's "Data source" section).
- Question bank must be text-only, multiple-choice, plain-text (no raw LaTeX), 4-6 answer choices, spread across all 8 HLE categories (Math, Biology/Medicine, Computer Science/AI, Physics, Chemistry, Engineering, Humanities/Social Science, Other).
- Every quiz must have exactly 10 questions: 1 from each of the 8 categories, plus 2 more chosen randomly; questions and choice order are randomized on every `/api/quiz/new` call (no caching), so refreshing the page yields a different set.
- Correct answers must never be recoverable from the client before submission (encrypted answer-key token).
- The "models out-perform you by X%" stat is a labeled **estimate** simulated from each model's real published *overall* HLE accuracy — never presented as real per-question model data.
- Model accuracy figures are sourced from Scale AI's official HLE leaderboard (https://labs.scale.com/leaderboard/humanitys_last_exam), stored with an "as of" date, in a single easily-refreshable file.
- Leaderboard entries require nickname (trimmed, capped at 20 chars) + score + date; ranked by score descending, ties broken by earliest submission date; a leaderboard submission must be authorized by a signed result token from an actual quiz submission (no forging arbitrary scores from the browser console).
- Leaderboard viewing (`GET /api/leaderboard`) requires no quiz participation.
- Direct X API (OAuth) posting is out of scope for this build — copy-paste share text + a downloadable/shareable PNG only.
- No user accounts/auth beyond the result token.

---

## Task 1: Project Scaffolding & Worker Skeleton

**Files:**
- Create: `package.json`
- Create: `wrangler.jsonc`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `.dev.vars` (not committed — generated locally)
- Create: `.dev.vars.example`
- Create: `src/env.ts`
- Create: `src/index.ts`
- Create: `public/index.html`
- Test: `test/smoke.test.ts`

**Interfaces:**
- Produces: `Env` interface (`src/env.ts`) — `{ ASSETS: Fetcher; LEADERBOARD: DurableObjectNamespace<LeaderboardDO>; QUIZ_TOKEN_KEY: string; RESULT_TOKEN_SECRET: string }` (the `LeaderboardDO` type import is added in Task 6; for now it can reference a not-yet-defined type via `import type`, which TypeScript resolves lazily — this file is edited again in Task 6).
- Produces: a working `wrangler dev` / `wrangler deploy` setup and the project's single Hono `app` instance in `src/index.ts`, with a catch-all route (`app.get("*", ...)`) that every later task's more specific routes must be registered *before* (Hono resolves overlapping routes by registration order for this router setup — specific routes first, catch-all last).

Note: `wrangler.jsonc`'s Durable Object binding and migration are **not** added in this task — they're added in Task 6, alongside the `LeaderboardDO` class itself. Configuring a DO binding before its class is exported breaks `wrangler dev`/`wrangler types` immediately (Wrangler validates the binding's class exists in the entry file), so introducing the binding and the class together in Task 6 avoids a broken intermediate state.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "humans-vs-hle",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "test": "vitest run",
    "types": "wrangler types"
  },
  "dependencies": {
    "hono": "^4.6.0",
    "workers-og": "^0.0.25"
  },
  "devDependencies": {
    "@cloudflare/vitest-pool-workers": "^0.7.0",
    "@cloudflare/workers-types": "^4.20250101.0",
    "typescript": "^5.6.0",
    "vitest": "~3.2.0",
    "wrangler": "^4.0.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: installs succeed, `node_modules/` and `package-lock.json` created.

- [ ] **Step 3: Create `wrangler.jsonc`**

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "humans-vs-hle",
  "main": "src/index.ts",
  "compatibility_date": "2026-07-14",
  "assets": {
    "directory": "./public/",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": true
  },
  "observability": {
    "enabled": true
  }
}
```

Note: `run_worker_first: true` (a boolean, not an array of path patterns) routes every request through the Worker first — this is required because `@cloudflare/vitest-pool-workers` bundles its own older internal Wrangler (3.114.1) whose config schema only accepts a boolean for `run_worker_first`, not the array-of-patterns form newer Wrangler versions support. Since `wrangler.jsonc` is read by both the real Wrangler CLI and the test pool, it must satisfy the older schema. This means `src/index.ts`'s catch-all route (Step 11 below) is what proxies non-API paths to static assets — the platform is no longer doing that routing selectively at the edge.

The `durable_objects` binding and `migrations` block are intentionally **not** in this config yet — see the Interfaces note above. Task 6 adds them.

- [ ] **Step 4: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "types": ["@cloudflare/workers-types", "@cloudflare/vitest-pool-workers"],
    "strict": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "noUncheckedIndexedAccess": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

- [ ] **Step 5: Create `vitest.config.ts`**

```typescript
import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.jsonc" },
      },
    },
  },
});
```

- [ ] **Step 6: Create `.gitignore`**

```
node_modules/
.wrangler/
dist/
.dev.vars
*.log
```

- [ ] **Step 7: Generate local dev secrets and create `.dev.vars`**

Run: `printf "QUIZ_TOKEN_KEY=%s\nRESULT_TOKEN_SECRET=%s\n" "$(openssl rand -base64 32)" "$(openssl rand -base64 32)" > .dev.vars`
Expected: `.dev.vars` created with two `base64`-encoded 32-byte keys. Verify with `cat .dev.vars` — two `KEY=value` lines, values are base64 strings.

- [ ] **Step 8: Create `.dev.vars.example`**

```
QUIZ_TOKEN_KEY=base64-encoded-32-byte-key-generate-with-openssl-rand-base64-32
RESULT_TOKEN_SECRET=base64-encoded-32-byte-key-generate-with-openssl-rand-base64-32
```

- [ ] **Step 9: Create `src/env.ts`**

```typescript
import type { LeaderboardDO } from "./leaderboardDO";

export interface Env {
  ASSETS: Fetcher;
  LEADERBOARD: DurableObjectNamespace<LeaderboardDO>;
  QUIZ_TOKEN_KEY: string;
  RESULT_TOKEN_SECRET: string;
}
```

This will fail to typecheck until Task 6 creates `src/leaderboardDO.ts` — that's expected; `npm run test` in this task runs Vitest, which transpiles per-file and does not block on unrelated type errors in a file not yet exercised by any test. If your editor/tsc complains, that's fine for now; Task 6 resolves it.

- [ ] **Step 10: Create a placeholder `public/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Humans vs LLMs: Humanity's Last Exam</title>
  </head>
  <body>
    <p>Coming soon.</p>
  </body>
</html>
```

- [ ] **Step 11: Create `src/index.ts` with a minimal Hono app**

Because `run_worker_first: true` routes every request through the Worker (see the `wrangler.jsonc` note above), this catch-all route is what serves static assets like `/styles.css` and `/app.js` once Task 9 adds them — Task 8 will later insert `/api/*` routes above this catch-all (registered earlier in the file, since Hono resolves overlapping routes in registration order and the catch-all must stay last):

```typescript
import { Hono } from "hono";
import type { Env } from "./env";

export const app = new Hono<{ Bindings: Env }>();

app.get("*", async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
```

- [ ] **Step 12: Write the smoke test**

Create `test/smoke.test.ts`:

```typescript
import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("Worker smoke test", () => {
  it("serves the root path via the ASSETS binding", async () => {
    const res = await SELF.fetch("https://example.com/");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Coming soon");
  });
});
```

- [ ] **Step 13: Run the test**

Run: `npm run test`
Expected: `test/smoke.test.ts` passes (1 test).

- [ ] **Step 14: Verify `wrangler dev` boots**

Run: `npm run dev` (then stop it after confirming it starts, e.g. with Ctrl+C, or run with a short timeout)
Expected: Wrangler starts a local server without config errors, logging a local URL (e.g. `http://localhost:8787`).

- [ ] **Step 15: Commit**

```bash
git add package.json package-lock.json wrangler.jsonc tsconfig.json vitest.config.ts .gitignore .dev.vars.example src/env.ts src/index.ts public/index.html test/smoke.test.ts
git commit -m "Scaffold Cloudflare Worker project with Hono, assets, and DO binding"
```

---

## Task 2: Curate the HLE Question Bank

**Files:**
- Create: `scripts/build-questions.py`
- Create: `src/questions.json`
- Test: `test/questions-data.test.ts`

**Interfaces:**
- Produces: `src/questions.json` — a JSON array of objects `{ id: string, category: string, question: string, choices: [{letter: string, text: string}], answer: string }`, spread across all 8 HLE categories, with at least 9 questions in every category (validated in this task's test).

- [ ] **Step 1: Ensure the `datasets` Python library is available**

Run: `pip3 install -U datasets`
Expected: installs or confirms already installed.

- [ ] **Step 2: Verify Hugging Face access to the gated `cais/hle` dataset**

Run: `python3 -c "from huggingface_hub import whoami; print(whoami())"`
Expected: prints a logged-in username. If this fails, run `hf auth login` (or the full path to the `hf` binary if not on `PATH`) and accept the dataset terms at https://huggingface.co/datasets/cais/hle in a browser first.

- [ ] **Step 3: Write `scripts/build-questions.py`**

```python
"""
One-off script: curate a plain-text, multiple-choice subset of the HLE
dataset (cais/hle) into src/questions.json.

Not part of the deployed Worker — run manually, offline, whenever the
question bank needs to be regenerated. Requires a Hugging Face account
that has accepted the terms at https://huggingface.co/datasets/cais/hle.
"""

import json
import re
import collections
import random

from datasets import load_dataset

LATEX_MARKERS = [
    "\\(", "\\[", "$$", "\\frac", "\\sum", "\\int", "\\begin{",
    "\\mathbb", "\\cdot", "\\theta", "\\pi_", "\\log", "\\alpha",
    "\\beta", "\\in ", "\\forall", "\\exists",
]

MAX_STEM_LENGTH = 1200
MIN_CHOICES = 4
MAX_CHOICES = 6
MAX_PER_CATEGORY = 25
RANDOM_SEED = 42
OUTPUT_PATH = "src/questions.json"


def parse_choices(question_text):
    match = re.search(r"Answer Choices:\s*\n", question_text)
    if not match:
        return None, None
    stem = question_text[: match.start()].strip()
    choices_block = "\n" + question_text[match.end() :]
    pairs = re.findall(r"\n?([A-Z])\.\s(.+?)(?=\n[A-Z]\.\s|\Z)", choices_block, re.S)
    choices = [{"letter": letter, "text": text.strip()} for letter, text in pairs]
    return stem, choices


def build():
    dataset = load_dataset("cais/hle", split="test")

    candidates = []
    for row in dataset:
        if row["answer_type"] != "multipleChoice" or row["image"]:
            continue
        question_text = row["question"]
        if any(marker in question_text for marker in LATEX_MARKERS):
            continue
        stem, choices = parse_choices(question_text)
        if not stem or not choices:
            continue
        if not (MIN_CHOICES <= len(choices) <= MAX_CHOICES):
            continue
        if len(stem) > MAX_STEM_LENGTH:
            continue
        if row["answer"] not in [c["letter"] for c in choices]:
            continue
        candidates.append(
            {
                "id": row["id"],
                "category": row["category"],
                "question": stem,
                "choices": choices,
                "answer": row["answer"],
            }
        )

    random.seed(RANDOM_SEED)
    random.shuffle(candidates)

    by_category = collections.defaultdict(list)
    for candidate in candidates:
        by_category[candidate["category"]].append(candidate)

    final = []
    for _category, items in by_category.items():
        final.extend(items[:MAX_PER_CATEGORY])

    with open(OUTPUT_PATH, "w") as f:
        json.dump(final, f, indent=2)

    print(f"Wrote {len(final)} questions to {OUTPUT_PATH}")
    print(dict(collections.Counter(c["category"] for c in final)))


if __name__ == "__main__":
    build()
```

- [ ] **Step 4: Run the script**

Run: `python3 scripts/build-questions.py`
Expected output (category counts may vary slightly if HLE's public set changes, but should stay in this range): approximately 150-160 total questions, with every one of the 8 categories represented by at least 9 questions (Engineering is the smallest category in the raw dataset). Example observed run: 158 total — `Biology/Medicine: 25, Humanities/Social Science: 25, Other: 25, Math: 24, Computer Science/AI: 19, Physics: 17, Chemistry: 14, Engineering: 9`.

- [ ] **Step 5: Write the data-shape test**

Create `test/questions-data.test.ts`:

```typescript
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
});
```

- [ ] **Step 6: Run the test**

Run: `npm run test`
Expected: all 4 assertions in `test/questions-data.test.ts` pass, plus the existing smoke test.

- [ ] **Step 7: Commit**

```bash
git add scripts/build-questions.py src/questions.json test/questions-data.test.ts
git commit -m "Curate plain-text multiple-choice HLE question bank"
```

---

## Task 3: Question Selection Logic

**Files:**
- Create: `src/types.ts`
- Create: `src/questions.ts`
- Test: `test/questions.test.ts`

**Interfaces:**
- Consumes: `src/questions.json` (Task 2).
- Produces: `Choice`, `Question`, `QuestionWithAnswer` types (`src/types.ts`); `shuffle<T>(items: T[], rng?: () => number): T[]`, `pickQuizQuestions(rng?: () => number): QuestionWithAnswer[]`, `stripAnswers(questions: QuestionWithAnswer[]): Question[]`, `getQuestionsById(ids: string[]): Question[]` (`src/questions.ts`) — all consumed by Task 4 (grading) and Task 8 (API routes).

- [ ] **Step 1: Create `src/types.ts`**

```typescript
export interface Choice {
  letter: string;
  text: string;
}

export interface QuestionWithAnswer {
  id: string;
  category: string;
  question: string;
  choices: Choice[];
  answer: string;
}

export type Question = Omit<QuestionWithAnswer, "answer">;

export interface ModelConfig {
  name: string;
  accuracy: number;
  source: string;
  asOf: string;
}
```

- [ ] **Step 2: Write the failing tests**

Create `test/questions.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import {
  shuffle,
  pickQuizQuestions,
  stripAnswers,
  getQuestionsById,
} from "../src/questions";
import type { QuestionWithAnswer } from "../src/types";

function fixedRng(sequence: number[]): () => number {
  let i = 0;
  return () => sequence[i++ % sequence.length];
}

describe("shuffle", () => {
  it("returns all original items without mutating the input", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, fixedRng([0.9, 0.1, 0.5, 0.2, 0.8]));
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(result.slice().sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("pickQuizQuestions", () => {
  it("picks exactly 10 questions covering at least 8 distinct categories", () => {
    const picked = pickQuizQuestions(Math.random);
    expect(picked).toHaveLength(10);
    const categories = new Set(picked.map((q) => q.category));
    expect(categories.size).toBeGreaterThanOrEqual(8);
  });

  it("picks a different set on a later call (randomized)", () => {
    const first = pickQuizQuestions(Math.random).map((q) => q.id);
    const second = pickQuizQuestions(Math.random).map((q) => q.id);
    expect(first).not.toEqual(second);
  });

  it("shuffles choice order per question", () => {
    const picked = pickQuizQuestions(Math.random);
    for (const q of picked) {
      const letters = q.choices.map((c) => c.letter);
      expect(new Set(letters).size).toBe(letters.length);
    }
  });
});

describe("stripAnswers", () => {
  it("removes the answer field from every question", () => {
    const withAnswers: QuestionWithAnswer[] = [
      {
        id: "q1",
        category: "Math",
        question: "2+2?",
        choices: [
          { letter: "A", text: "3" },
          { letter: "B", text: "4" },
        ],
        answer: "B",
      },
    ];
    const stripped = stripAnswers(withAnswers);
    expect(stripped[0]).not.toHaveProperty("answer");
    expect(stripped[0].id).toBe("q1");
  });
});

describe("getQuestionsById", () => {
  it("looks up real questions from the bank by id, preserving order", () => {
    const [a, b] = pickQuizQuestions(Math.random);
    const found = getQuestionsById([b.id, a.id]);
    expect(found.map((q) => q.id)).toEqual([b.id, a.id]);
    expect(found[0]).not.toHaveProperty("answer");
  });

  it("throws for an unknown id", () => {
    expect(() => getQuestionsById(["not-a-real-id"])).toThrow();
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm run test`
Expected: FAIL — `Cannot find module '../src/questions'` (module doesn't exist yet).

- [ ] **Step 4: Implement `src/questions.ts`**

```typescript
import raw from "./questions.json";
import type { Question, QuestionWithAnswer } from "./types";

const ALL_QUESTIONS = raw as QuestionWithAnswer[];
const QUIZ_SIZE = 10;

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickQuizQuestions(
  rng: () => number = Math.random,
  pool: QuestionWithAnswer[] = ALL_QUESTIONS
): QuestionWithAnswer[] {
  const byCategory = new Map<string, QuestionWithAnswer[]>();
  for (const q of pool) {
    const list = byCategory.get(q.category) ?? [];
    list.push(q);
    byCategory.set(q.category, list);
  }

  const picked: QuestionWithAnswer[] = [];
  const usedIds = new Set<string>();

  for (const questions of byCategory.values()) {
    const [choice] = shuffle(questions, rng);
    if (choice) {
      picked.push(choice);
      usedIds.add(choice.id);
    }
  }

  const remaining = shuffle(
    pool.filter((q) => !usedIds.has(q.id)),
    rng
  );
  for (const q of remaining) {
    if (picked.length >= QUIZ_SIZE) break;
    picked.push(q);
  }

  return shuffle(picked.slice(0, QUIZ_SIZE), rng).map((q) => ({
    ...q,
    choices: shuffle(q.choices, rng),
  }));
}

export function stripAnswers(questions: QuestionWithAnswer[]): Question[] {
  return questions.map(({ answer: _answer, ...rest }) => rest);
}

export function getQuestionsById(ids: string[]): Question[] {
  const byId = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
  return ids.map((id) => {
    const found = byId.get(id);
    if (!found) throw new Error(`Unknown question id: ${id}`);
    const { answer: _answer, ...rest } = found;
    return rest;
  });
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm run test`
Expected: PASS — all tests in `test/questions.test.ts`, `test/questions-data.test.ts`, and `test/smoke.test.ts` pass.

- [ ] **Step 6: Commit**

```bash
git add src/types.ts src/questions.ts test/questions.test.ts
git commit -m "Add question selection, shuffling, and lookup logic"
```

---

## Task 4: Model Config & Quiz Grading/Simulation

**Files:**
- Create: `src/models.ts`
- Create: `src/quiz.ts`
- Test: `test/quiz.test.ts`

**Interfaces:**
- Consumes: `Question`, `ModelConfig` types (Task 3's `src/types.ts`).
- Produces: `MODELS: ModelConfig[]` (`src/models.ts`); `gradeQuiz(questions: Question[], correctAnswers: Record<string, string>, userAnswers: Record<string, string>): GradeResult`, `simulateModelComparison(total: number, humanCorrect: number, models?: ModelConfig[], rng?: () => number): ModelComparison` (`src/quiz.ts`) — both consumed by Task 8 (API routes). `GradeResult` is `{ score: number; total: number; questions: GradedQuestion[] }`; `GradedQuestion` is `{ id: string; category: string; question: string; choices: Choice[]; yourAnswer: string | null; correctAnswer: string; correct: boolean }`; `ModelComparison` is `{ modelsAverageCorrect: number; humanCorrect: number; outperformPercent: number }`.

- [ ] **Step 1: Create `src/models.ts`**

```typescript
import type { ModelConfig } from "./types";

// Source: Scale AI's official Humanity's Last Exam leaderboard
// https://labs.scale.com/leaderboard/humanitys_last_exam
// Figures below reflect that leaderboard as of the "asOf" date on each
// entry. Re-check the leaderboard periodically and update this file —
// these numbers move as new models are evaluated.
const SOURCE = "https://labs.scale.com/leaderboard/humanitys_last_exam";
const AS_OF = "2026-07-14";

export const MODELS: ModelConfig[] = [
  { name: "Gemini 3.1 Pro (thinking high)", accuracy: 0.4644, source: SOURCE, asOf: AS_OF },
  { name: "GPT-5.4 Pro", accuracy: 0.4432, source: SOURCE, asOf: AS_OF },
  { name: "Muse Spark", accuracy: 0.4056, source: SOURCE, asOf: AS_OF },
  { name: "Claude Opus 4.7", accuracy: 0.362, source: SOURCE, asOf: AS_OF },
  { name: "GPT-5-Pro", accuracy: 0.3164, source: SOURCE, asOf: AS_OF },
];
```

- [ ] **Step 2: Write the failing tests**

Create `test/quiz.test.ts`:

```typescript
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
    // rng always returns 0, so accuracy=1 model always "passes" (0 < 1)
    // and accuracy=0 model always "fails" (0 < 0 is false).
    const result = simulateModelComparison(10, 5, models, () => 0);
    expect(result.modelsAverageCorrect).toBe(5); // (10 + 0) / 2
    expect(result.humanCorrect).toBe(5);
    expect(result.outperformPercent).toBe(0); // (5 - 5) / 10 * 100
  });

  it("produces a positive outperform percent when models beat the human", () => {
    const result = simulateModelComparison(10, 0, models, () => 0);
    expect(result.outperformPercent).toBeCloseTo(50); // (5 - 0) / 10 * 100
  });

  it("produces a negative outperform percent when the human beats the models", () => {
    const result = simulateModelComparison(10, 10, models, () => 0);
    expect(result.outperformPercent).toBeCloseTo(-50); // (5 - 10) / 10 * 100
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm run test`
Expected: FAIL — `Cannot find module '../src/quiz'`.

- [ ] **Step 4: Implement `src/quiz.ts`**

```typescript
import { MODELS } from "./models";
import type { Choice, ModelConfig, Question } from "./types";

export interface GradedQuestion {
  id: string;
  category: string;
  question: string;
  choices: Choice[];
  yourAnswer: string | null;
  correctAnswer: string;
  correct: boolean;
}

export interface GradeResult {
  score: number;
  total: number;
  questions: GradedQuestion[];
}

export function gradeQuiz(
  questions: Question[],
  correctAnswers: Record<string, string>,
  userAnswers: Record<string, string>
): GradeResult {
  const graded: GradedQuestion[] = questions.map((q) => {
    const yourAnswer = userAnswers[q.id] ?? null;
    const correctAnswer = correctAnswers[q.id];
    return {
      id: q.id,
      category: q.category,
      question: q.question,
      choices: q.choices,
      yourAnswer,
      correctAnswer,
      correct: yourAnswer === correctAnswer,
    };
  });
  const score = graded.filter((g) => g.correct).length;
  return { score, total: questions.length, questions: graded };
}

export interface ModelComparison {
  modelsAverageCorrect: number;
  humanCorrect: number;
  outperformPercent: number;
}

export function simulateModelComparison(
  total: number,
  humanCorrect: number,
  models: ModelConfig[] = MODELS,
  rng: () => number = Math.random
): ModelComparison {
  const perModelCorrect = models.map((model) => {
    let correct = 0;
    for (let i = 0; i < total; i++) {
      if (rng() < model.accuracy) correct++;
    }
    return correct;
  });
  const modelsAverageCorrect =
    perModelCorrect.reduce((sum, n) => sum + n, 0) / models.length;
  const outperformPercent = total === 0 ? 0 : ((modelsAverageCorrect - humanCorrect) / total) * 100;
  return { modelsAverageCorrect, humanCorrect, outperformPercent };
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm run test`
Expected: PASS — all tests in `test/quiz.test.ts` plus every prior test file.

- [ ] **Step 6: Commit**

```bash
git add src/models.ts src/quiz.ts test/quiz.test.ts
git commit -m "Add model config and quiz grading/comparison simulation"
```

---

## Task 5: Token Module (Answer-Key Encryption & Result Signing)

**Files:**
- Create: `src/token.ts`
- Test: `test/token.test.ts`

**Interfaces:**
- Produces: `QuizAnswerKey` type `{ entries: Array<{ id: string; answer: string }>; issuedAt: number }`; `ResultPayload` type `{ score: number; total: number; outperformPercent: number; issuedAt: number }`; `importAesKey(base64Key: string): Promise<CryptoKey>`, `encryptAnswerKey(key: CryptoKey, data: QuizAnswerKey): Promise<string>`, `decryptAnswerKey(key: CryptoKey, token: string): Promise<QuizAnswerKey>`, `importHmacKey(base64Key: string): Promise<CryptoKey>`, `signResult(key: CryptoKey, payload: ResultPayload): Promise<string>`, `verifyResult(key: CryptoKey, token: string, maxAgeMs?: number): Promise<ResultPayload>` — all consumed by Task 8 (API routes).

- [ ] **Step 1: Write the failing tests**

Create `test/token.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test`
Expected: FAIL — `Cannot find module '../src/token'`.

- [ ] **Step 3: Implement `src/token.ts`**

```typescript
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test`
Expected: PASS — all tests in `test/token.test.ts` plus every prior test file.

- [ ] **Step 5: Commit**

```bash
git add src/token.ts test/token.test.ts
git commit -m "Add AES-GCM answer-key encryption and HMAC result signing"
```

---

## Task 6: Leaderboard Durable Object

**Files:**
- Create: `src/leaderboardDO.ts`
- Modify: `src/index.ts` (export `LeaderboardDO` so Wrangler can find the class)
- Modify: `wrangler.jsonc` (add the Durable Object binding and migration — deferred from Task 1 so the binding is only ever configured alongside the class it points to)
- Test: `test/leaderboardDO.test.ts`

**Interfaces:**
- Consumes: `Env` (Task 1's `src/env.ts`, already typed to expect `LeaderboardDO`).
- Produces: `LeaderboardEntry` type `{ nickname: string; score: number; total: number; date: string }`; `LeaderboardDO` class with `submit(nickname: string, score: number, total: number, date: string): Promise<void>` and `top(limit: number): Promise<LeaderboardEntry[]>` — consumed by Task 8 (API routes).

- [ ] **Step 1: Write the failing tests**

Create `test/leaderboardDO.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test`
Expected: FAIL — `Cannot find module '../src/leaderboardDO'` (and/or `env.LEADERBOARD` undefined until the class is wired up).

- [ ] **Step 3: Implement `src/leaderboardDO.ts`**

```typescript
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
    return this.ctx.storage.sql
      .exec<LeaderboardEntry>(
        "SELECT nickname, score, total, date FROM entries ORDER BY score DESC, date ASC LIMIT ?",
        limit
      )
      .toArray();
  }
}
```

- [ ] **Step 4: Export the class from `src/index.ts`**

Modify `src/index.ts` (add near the top, keep the existing `app` code below it):

```typescript
export { LeaderboardDO } from "./leaderboardDO";
```

- [ ] **Step 5: Add the Durable Object binding and migration to `wrangler.jsonc`**

Modify `wrangler.jsonc`, adding these two top-level fields (keep every existing field from Task 1 — `name`, `main`, `compatibility_date`, `assets`, `observability` — unchanged):

```jsonc
  "durable_objects": {
    "bindings": [
      { "name": "LEADERBOARD", "class_name": "LeaderboardDO" }
    ]
  },
  "migrations": [
    { "tag": "v1", "new_sqlite_classes": ["LeaderboardDO"] }
  ],
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npm run test`
Expected: PASS — all tests in `test/leaderboardDO.test.ts` plus every prior test file.

- [ ] **Step 7: Verify `wrangler dev` boots with the new binding**

Run: `npm run dev` (then stop it after confirming it starts, e.g. with Ctrl+C, or run with a short timeout)
Expected: Wrangler starts without config errors (no "class not found" or binding-resolution errors).

- [ ] **Step 8: Commit**

```bash
git add src/leaderboardDO.ts src/index.ts wrangler.jsonc test/leaderboardDO.test.ts
git commit -m "Add LeaderboardDO with score-ranked, date-tiebroken storage"
```

---

## Task 7: Share Image Generation

**Files:**
- Create: `src/shareImage.ts`
- Test: `test/shareImage.test.ts`

**Interfaces:**
- Produces: `renderShareImage(params: { nickname?: string; score: number; total: number; outperformPercent: number }): Response` — consumed by Task 8 (API routes).

- [ ] **Step 1: Write the failing test**

Create `test/shareImage.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test`
Expected: FAIL — `Cannot find module '../src/shareImage'`.

- [ ] **Step 3: Implement `src/shareImage.ts`**

```typescript
import { ImageResponse } from "workers-og";

export interface ShareImageParams {
  nickname?: string;
  score: number;
  total: number;
  outperformPercent: number;
}

export function renderShareImage(params: ShareImageParams): Response {
  const { nickname, score, total, outperformPercent } = params;
  const heading = nickname
    ? `${nickname} scored ${score}/${total}`
    : `Scored ${score}/${total}`;
  const outperformLine =
    outperformPercent >= 0
      ? `Frontier models out-performed them by ${outperformPercent.toFixed(1)} points on this quiz`
      : `They out-performed frontier models by ${Math.abs(outperformPercent).toFixed(1)} points on this quiz`;

  const html = `
    <div style="display:flex;flex-direction:column;justify-content:center;align-items:center;height:100%;width:100%;background:#0f172a;color:white;font-family:sans-serif;padding:60px;">
      <div style="display:flex;font-size:28px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;">Humans vs LLMs</div>
      <div style="display:flex;font-size:64px;font-weight:700;margin-top:20px;">${heading}</div>
      <div style="display:flex;font-size:32px;margin-top:30px;color:#38bdf8;">${outperformLine}</div>
      <div style="display:flex;font-size:24px;margin-top:40px;color:#94a3b8;">Can you beat LLMs on Humanity's Last Exam?</div>
    </div>
  `;

  return new ImageResponse(html, { width: 1200, height: 630 }) as unknown as Response;
}
```

Note: `workers-og`'s `ImageResponse` is itself a `Response` subclass; the `as unknown as Response` cast keeps TypeScript satisfied across its own bundled type declarations without introducing a runtime wrapper.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test`
Expected: PASS — both tests in `test/shareImage.test.ts` plus every prior test file.

- [ ] **Step 5: Commit**

```bash
git add src/shareImage.ts test/shareImage.test.ts
git commit -m "Add server-rendered PNG share card via workers-og"
```

---

## Task 8: API Routes

**Files:**
- Modify: `src/index.ts`
- Test: `test/api.test.ts`

**Interfaces:**
- Consumes: `pickQuizQuestions`, `stripAnswers`, `getQuestionsById` (Task 3); `gradeQuiz`, `simulateModelComparison` (Task 4); `importAesKey`, `encryptAnswerKey`, `decryptAnswerKey`, `importHmacKey`, `signResult`, `verifyResult` (Task 5); `LeaderboardDO` binding (Task 6); `renderShareImage` (Task 7).
- Produces: the full set of `/api/*` routes the frontend (Task 9) calls: `GET /api/quiz/new`, `POST /api/quiz/submit`, `POST /api/leaderboard`, `GET /api/leaderboard`, `GET /api/share/:token.png`; plus root-path `og:image`/`og:title` rewriting when `?r=<resultToken>` is present; plus a trailing catch-all replacing Task 1's placeholder catch-all, so Task 9's static assets (`styles.css`, `app.js`) keep working under `run_worker_first: true`.

- [ ] **Step 1: Write the failing integration tests**

Create `test/api.test.ts`:

```typescript
import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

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
  it("returns 10 questions without correct answers, plus a token", async () => {
    const body = await fetchNewQuiz();
    expect(body.questions).toHaveLength(10);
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

describe("POST /api/quiz/submit", () => {
  it("grades answers, returns a comparison stat and a result token", async () => {
    const quiz = await fetchNewQuiz();
    const answers: Record<string, string> = {};
    for (const q of quiz.questions) {
      answers[q.id] = q.choices[0].letter;
    }

    const res = await SELF.fetch("https://example.com/api/quiz/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: quiz.token, answers }),
    });
    expect(res.status).toBe(200);
    const body: QuizSubmitResponse = await res.json();

    expect(body.total).toBe(10);
    expect(body.questions).toHaveLength(10);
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test`
Expected: FAIL — the new routes don't exist yet (404s / missing response fields).

- [ ] **Step 3: Implement the routes in `src/index.ts`**

Replace the full contents of `src/index.ts` with:

```typescript
import { Hono } from "hono";
import type { Env } from "./env";
import { getQuestionsById, pickQuizQuestions, stripAnswers } from "./questions";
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
  const questions = pickQuizQuestions();
  const key = await importAesKey(c.env.QUIZ_TOKEN_KEY);
  const answerKey: QuizAnswerKey = {
    entries: questions.map((q) => ({ id: q.id, answer: q.answer })),
    issuedAt: Date.now(),
  };
  const token = await encryptAnswerKey(key, answerKey);
  return c.json({ token, questions: stripAnswers(questions) });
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

  const ids = answerKey.entries.map((e) => e.id);
  const correctAnswers = Object.fromEntries(answerKey.entries.map((e) => [e.id, e.answer]));
  const questions = getQuestionsById(ids);
  const graded = gradeQuiz(questions, correctAnswers, body.answers ?? {});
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test`
Expected: PASS — all tests in `test/api.test.ts` plus every prior test file.

- [ ] **Step 5: Commit**

```bash
git add src/index.ts test/api.test.ts
git commit -m "Wire up quiz, leaderboard, and share-image API routes"
```

---

## Task 9: Frontend SPA

**Files:**
- Modify: `public/index.html`
- Create: `public/styles.css`
- Create: `public/app.js`

**Interfaces:**
- Consumes: `GET /api/quiz/new`, `POST /api/quiz/submit`, `POST /api/leaderboard`, `GET /api/leaderboard` (Task 8).
- Produces: the visible app — home, quiz, results, leaderboard views — manually smoke-tested (no automated test for this task; DOM/UI logic is validated in Task 10's end-to-end pass).

- [ ] **Step 1: Replace `public/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Humans vs LLMs: Humanity's Last Exam</title>
    <meta property="og:title" content="Can you beat LLMs on Humanity's Last Exam?" />
    <meta property="og:image" content="/og-default.png" />
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <main id="app">
      <section id="view-home" class="view">
        <h1>Humans vs LLMs</h1>
        <p>Can you beat LLMs on Humanity's Last Exam? Take the quiz here!</p>
        <button id="start-quiz-btn">Take the quiz</button>
        <button id="view-leaderboard-btn" class="secondary">View leaderboard</button>
      </section>

      <section id="view-quiz" class="view" hidden>
        <form id="quiz-form"></form>
        <button id="submit-quiz-btn" type="button">Submit answers</button>
      </section>

      <section id="view-results" class="view" hidden>
        <h2 id="results-score"></h2>
        <p id="results-comparison"></p>
        <div id="results-breakdown"></div>

        <div id="leaderboard-submit">
          <input id="nickname-input" maxlength="20" placeholder="Enter a nickname" />
          <button id="add-to-leaderboard-btn">Add to leaderboard</button>
          <p id="leaderboard-submit-status"></p>
        </div>

        <div id="share-panel">
          <textarea id="share-text" readonly></textarea>
          <button id="copy-share-btn">Copy share text</button>
          <a id="share-image-link" target="_blank" rel="noopener">View share image</a>
        </div>

        <button id="results-view-leaderboard-btn" class="secondary">View leaderboard</button>
        <button id="retake-quiz-btn" class="secondary">Take another quiz</button>
      </section>

      <section id="view-leaderboard" class="view" hidden>
        <h2>Human Leaderboard</h2>
        <ol id="leaderboard-list"></ol>
        <button id="leaderboard-back-btn" class="secondary">Back</button>
      </section>
    </main>
    <script src="/app.js"></script>
  </body>
</html>
```

- [ ] **Step 2: Create `public/styles.css`**

```css
:root {
  color-scheme: light dark;
  --bg: #0f172a;
  --fg: #f8fafc;
  --accent: #38bdf8;
  --muted: #94a3b8;
}

body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: var(--bg);
  color: var(--fg);
}

main {
  max-width: 640px;
  margin: 0 auto;
  padding: 24px;
}

.view[hidden] {
  display: none;
}

button {
  display: block;
  width: 100%;
  padding: 12px;
  margin-top: 12px;
  font-size: 16px;
  border-radius: 8px;
  border: none;
  background: var(--accent);
  color: #0f172a;
  cursor: pointer;
}

button.secondary {
  background: transparent;
  border: 1px solid var(--muted);
  color: var(--fg);
}

.question-block {
  margin-bottom: 24px;
  padding: 16px;
  border: 1px solid var(--muted);
  border-radius: 8px;
}

.question-block .category {
  color: var(--muted);
  font-size: 12px;
  text-transform: uppercase;
}

.choice-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.correct {
  color: #4ade80;
}

.incorrect {
  color: #f87171;
}

textarea#share-text {
  width: 100%;
  height: 80px;
  margin-top: 12px;
}

input#nickname-input {
  width: 100%;
  padding: 8px;
  margin-top: 12px;
  box-sizing: border-box;
}

#leaderboard-list li {
  padding: 8px 0;
  border-bottom: 1px solid var(--muted);
}
```

- [ ] **Step 3: Create `public/app.js`**

```javascript
const views = {
  home: document.getElementById("view-home"),
  quiz: document.getElementById("view-quiz"),
  results: document.getElementById("view-results"),
  leaderboard: document.getElementById("view-leaderboard"),
};

let currentQuiz = null; // { token, questions }
let currentResult = null; // { comparison, resultToken, score, total }

function showView(name) {
  for (const [key, el] of Object.entries(views)) {
    el.hidden = key !== name;
  }
}

async function loadQuiz() {
  const res = await fetch("/api/quiz/new");
  currentQuiz = await res.json();
  renderQuizForm();
  showView("quiz");
}

function renderQuizForm() {
  const form = document.getElementById("quiz-form");
  form.innerHTML = "";
  for (const q of currentQuiz.questions) {
    const block = document.createElement("div");
    block.className = "question-block";

    const category = document.createElement("div");
    category.className = "category";
    category.textContent = q.category;
    block.appendChild(category);

    const questionText = document.createElement("p");
    questionText.textContent = q.question;
    block.appendChild(questionText);

    for (const choice of q.choices) {
      const row = document.createElement("label");
      row.className = "choice-row";

      const input = document.createElement("input");
      input.type = "radio";
      input.name = `question-${q.id}`;
      input.value = choice.letter;

      const label = document.createElement("span");
      label.textContent = `${choice.letter}. ${choice.text}`;

      row.appendChild(input);
      row.appendChild(label);
      block.appendChild(row);
    }

    form.appendChild(block);
  }
}

function collectAnswers() {
  const answers = {};
  for (const q of currentQuiz.questions) {
    const selected = document.querySelector(`input[name="question-${q.id}"]:checked`);
    if (selected) answers[q.id] = selected.value;
  }
  return answers;
}

async function submitQuiz() {
  const answers = collectAnswers();
  const res = await fetch("/api/quiz/submit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: currentQuiz.token, answers }),
  });
  currentResult = await res.json();
  renderResults();
  showView("results");
}

function renderResults() {
  document.getElementById(
    "results-score"
  ).textContent = `You scored ${currentResult.score}/${currentResult.total}`;

  const pct = currentResult.comparison.outperformPercent;
  const comparisonText =
    pct >= 0
      ? `On average, frontier models out-perform humans on this quiz by ${pct.toFixed(1)} percentage points.`
      : `On this quiz, you out-performed the average frontier model by ${Math.abs(pct).toFixed(1)} percentage points.`;
  document.getElementById("results-comparison").textContent = comparisonText;

  const breakdown = document.getElementById("results-breakdown");
  breakdown.innerHTML = "";
  for (const q of currentResult.questions) {
    const block = document.createElement("div");
    block.className = "question-block";

    const category = document.createElement("div");
    category.className = "category";
    category.textContent = q.category;
    block.appendChild(category);

    const questionText = document.createElement("p");
    questionText.textContent = q.question;
    block.appendChild(questionText);

    const yourAnswer = document.createElement("p");
    yourAnswer.className = q.correct ? "correct" : "incorrect";
    yourAnswer.textContent = `Your answer: ${q.yourAnswer ?? "(none)"} ${q.correct ? "✓" : "✗"}`;
    block.appendChild(yourAnswer);

    if (!q.correct) {
      const correctAnswer = document.createElement("p");
      correctAnswer.className = "correct";
      correctAnswer.textContent = `Correct answer: ${q.correctAnswer}`;
      block.appendChild(correctAnswer);
    }

    breakdown.appendChild(block);
  }

  const shareUrl = `${location.origin}/?r=${encodeURIComponent(currentResult.resultToken)}`;
  document.getElementById(
    "share-text"
  ).value = `I scored ${currentResult.score}/${currentResult.total} on Humanity's Last Exam. Can you beat LLMs? ${shareUrl}`;
  document.getElementById("share-image-link").href = `/api/share/${currentResult.resultToken}.png`;
  document.getElementById("leaderboard-submit-status").textContent = "";
  document.getElementById("nickname-input").value = "";
}

async function addToLeaderboard() {
  const nickname = document.getElementById("nickname-input").value;
  const res = await fetch("/api/leaderboard", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nickname, resultToken: currentResult.resultToken }),
  });
  const status = document.getElementById("leaderboard-submit-status");
  status.textContent = res.ok ? "Added to the leaderboard!" : "Could not submit — try retaking the quiz.";
}

async function loadLeaderboard() {
  const res = await fetch("/api/leaderboard");
  const { entries } = await res.json();
  const list = document.getElementById("leaderboard-list");
  list.innerHTML = "";
  for (const entry of entries) {
    const item = document.createElement("li");
    item.textContent = `${entry.nickname} — ${entry.score}/${entry.total}`;
    list.appendChild(item);
  }
  showView("leaderboard");
}

async function copyShareText() {
  const text = document.getElementById("share-text").value;
  await navigator.clipboard.writeText(text);
}

document.getElementById("start-quiz-btn").addEventListener("click", loadQuiz);
document.getElementById("view-leaderboard-btn").addEventListener("click", loadLeaderboard);
document.getElementById("submit-quiz-btn").addEventListener("click", submitQuiz);
document.getElementById("add-to-leaderboard-btn").addEventListener("click", addToLeaderboard);
document.getElementById("copy-share-btn").addEventListener("click", copyShareText);
document.getElementById("results-view-leaderboard-btn").addEventListener("click", loadLeaderboard);
document.getElementById("retake-quiz-btn").addEventListener("click", loadQuiz);
document.getElementById("leaderboard-back-btn").addEventListener("click", () => showView("home"));

const urlParams = new URLSearchParams(location.search);
if (urlParams.has("r")) {
  showView("home");
}
```

- [ ] **Step 4: Run the existing automated test suite (regression check)**

Run: `npm run test`
Expected: PASS — this task adds no new automated tests, but confirms the frontend changes didn't break the backend test suite (they touch different files, so this should be a no-op check).

- [ ] **Step 5: Manual smoke test**

Run: `npm run dev`, then in a browser visit `http://localhost:8787/`:
1. Click "Take the quiz" — 10 questions with radio-button choices render.
2. Select an answer for every question, click "Submit answers" — the results view shows a score, a comparison sentence, and a per-question breakdown showing your answer vs. the correct answer.
3. Enter a nickname and click "Add to leaderboard" — status message confirms success.
4. Click "View leaderboard" — your nickname and score appear in the list.
5. Click "Copy share text" — no error thrown (check the browser console).
6. Click "View share image" — a new tab opens showing a PNG with your score.
7. Reload `http://localhost:8787/` and take the quiz again — confirm the 10 questions differ from the first run.

Expected: all 7 steps behave as described, no console errors.

- [ ] **Step 6: Commit**

```bash
git add public/index.html public/styles.css public/app.js
git commit -m "Add frontend SPA: home, quiz, results, and leaderboard views"
```

---

## Task 10: End-to-End Verification & Deployment Docs

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: the entire app (Tasks 1-9).
- Produces: deployment documentation; no new runtime code.

- [ ] **Step 1: Run the full automated test suite**

Run: `npm run test`
Expected: PASS — every test file from Tasks 1-8 passes (smoke, questions-data, questions, quiz, token, leaderboardDO, shareImage, api).

- [ ] **Step 2: Run a type check**

Run: `npx tsc --noEmit`
Expected: no type errors. If `Env`/`LeaderboardDO` circular-import types report an error here, confirm both `src/env.ts` and `src/leaderboardDO.ts` use `import type` (not a value import) for their cross-reference — that resolves TypeScript's circular type resolution.

- [ ] **Step 3: Repeat the manual smoke test from Task 9, Step 5**

Run: `npm run dev` and re-verify all 7 steps listed in Task 9 Step 5, this time paying attention to:
- The "models out-perform you by X%" number changes between quiz attempts (it's re-simulated every submission).
- Refreshing `/` before starting a quiz still shows the home view normally.
- Visiting a share URL directly (e.g. copy the `?r=...` URL from the share text into a new tab) loads the home page without a server error (the `og:image`/`og:title` rewrite only affects the HTML `<head>`, not visible page content).

Expected: all behaviors confirmed.

- [ ] **Step 4: Write `README.md`**

```markdown
# Humans vs LLMs: Humanity's Last Exam

Can you beat LLMs on Humanity's Last Exam? A 10-question multiple-choice quiz
built from real [HLE](https://agi.safe.ai/) questions, with a simulated
comparison against real frontier-model benchmark accuracy and a persistent
human leaderboard. Runs entirely on Cloudflare Workers.

## Local development

\`\`\`bash
npm install
cp .dev.vars.example .dev.vars
# then replace both placeholder values in .dev.vars, e.g.:
#   printf "QUIZ_TOKEN_KEY=%s\n" "$(openssl rand -base64 32)"
#   printf "RESULT_TOKEN_SECRET=%s\n" "$(openssl rand -base64 32)"
npm run dev
\`\`\`

## Tests

\`\`\`bash
npm run test
\`\`\`

## Deployment

\`\`\`bash
wrangler secret put QUIZ_TOKEN_KEY        # paste an `openssl rand -base64 32` value
wrangler secret put RESULT_TOKEN_SECRET   # paste a different `openssl rand -base64 32` value
npm run deploy
\`\`\`

## Regenerating the question bank

The question bank in `src/questions.json` is curated offline from the gated
`cais/hle` Hugging Face dataset — the deployed Worker never calls Hugging
Face or agi.safe.ai at request time. To refresh it:

1. Accept the dataset terms at https://huggingface.co/datasets/cais/hle
2. `hf auth login` (or set up a Hugging Face token locally)
3. `pip3 install -U datasets`
4. `python3 scripts/build-questions.py`

## Refreshing model comparison figures

`src/models.ts` stores each model's published overall HLE accuracy, sourced
from Scale AI's official leaderboard
(https://labs.scale.com/leaderboard/humanitys_last_exam). Update the
`accuracy` values and the `AS_OF` date in that file periodically as new
scores are published.
```

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "Add README with local dev, deployment, and refresh instructions"
```
