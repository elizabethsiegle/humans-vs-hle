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
