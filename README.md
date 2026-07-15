# Humans vs LLMs: Humanity's Last Exam

Can you beat LLMs on Humanity's Last Exam? A 10-question multiple-choice quiz
built from real [HLE](https://agi.safe.ai/) questions, with a simulated
comparison against real frontier-model benchmark accuracy and a persistent
human leaderboard. Hosted on Cloudflare Workers, leaderboard maintained with durable objects.

Check it out on [Entire here](https://entire.io/gh/elizabethsiegle/humans-vs-hle/).

Entire captured the prompts, decisions, and reasoning behind this Opus 4.8-generated code and attaching it to my commits in git so the "why" behind the code won't get lost. Get on the waitlist now!

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars
# then replace both placeholder values in .dev.vars, e.g.:
#   printf "QUIZ_TOKEN_KEY=%s\n" "$(openssl rand -base64 32)"
#   printf "RESULT_TOKEN_SECRET=%s\n" "$(openssl rand -base64 32)"
npm run dev
```

## Tests

```bash
npm run test
```

## Deployment

```bash
wrangler secret put QUIZ_TOKEN_KEY        # paste an `openssl rand -base64 32` value
wrangler secret put RESULT_TOKEN_SECRET   # paste a different `openssl rand -base64 32` value
npm run deploy
```

## Regenerating the question bank

The question bank in `src/questions.json` is curated offline from the gated
`cais/hle` Hugging Face dataset: the deployed Worker never calls Hugging
Face or agi.safe.ai at request time. To refresh it:

1. Accept the dataset terms at https://huggingface.co/datasets/cais/hle
2. `hf auth login` (or set up a Hugging Face token locally)
3. `pip3 install -U datasets`
4. `python3 scripts/build-questions.py`

## Data source & citation

All quiz questions, answer choices, and correct answers are taken **verbatim**
from the [Humanity's Last Exam](https://huggingface.co/datasets/cais/hle) (HLE)
benchmark by the Center for AI Safety & Scale AI (MIT license). The build
script only filters to text-only multiple-choice questions and splits each
row's `question` field into a stem + parsed choices — the wording, options,
and answers are unchanged. Each question retains its HLE `id` and `author_name`
for attribution (surfaced per-question in the results view).

To cite the benchmark:

```bibtex
@article{phan2025lastexam,
      title = {A benchmark of expert-level academic questions to assess {AI} capabilities},
      author = {{Center for AI Safety} and {Scale AI} and {HLE Contributors Consortium}},
      journal = {Nature},
      volume = {649},
      pages = {1139--1146},
      year = {2026},
      doi = {10.1038/s41586-025-09962-4},
      eprint = {2501.14249},
      archivePrefix = {arXiv},
      primaryClass = {cs.LG},
      url = {https://arxiv.org/abs/2501.14249}
}
```

To cite an individual question, reference its HLE `id` (and `author_name` where
present) together with the dataset above — e.g. *"HLE question
`66fcfe789608881c6aecde88`, contributed by Mohammad M, Humanity's Last Exam
(cais/hle)."*

## Refreshing model comparison figures

`src/models.ts` stores each model's published overall HLE accuracy, sourced
from Scale AI's official leaderboard
(https://labs.scale.com/leaderboard/humanitys_last_exam). Update the
`accuracy` values and the `AS_OF` date in that file periodically as new
scores are published.
