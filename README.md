# 🧠 Humans vs LLMs 🤖

Can you beat the bots on [Humanity's Last Exam](https://agi.safe.ai/)?

This is a little quiz app: 10 real questions pulled straight from the HLE
benchmark — the one built to stump even the smartest frontier models. Answer
them, get your score, and see how you'd stack up against the LLMs on the exact
same questions. Then leave your name on the leaderboard.

Fair warning: these are genuinely brutal. Don't sweat it if the bots pull
ahead.

It runs entirely on Cloudflare Workers (Hono for routing, a Durable Object for
the leaderboard).

## Built with Entire

This app was built with Opus 4.8 and [Entire](https://entire.io) — the next
developer platform that captures the prompts, decisions, and reasoning behind
AI-generated code and attaches them to your commits in git, so the *why* behind
your code never gets lost. [Get on the waitlist](https://entire.io), and you
can browse [the code (and its story) on Entire](https://entire.io/gh/elizabethsiegle/humans-vs-hle).

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars
# fill in both secrets, e.g.:
#   printf "QUIZ_TOKEN_KEY=%s\n" "$(openssl rand -base64 32)"
#   printf "RESULT_TOKEN_SECRET=%s\n" "$(openssl rand -base64 32)"
npm run dev
```

Run the tests with `npm run test`.

## Deploy it

```bash
wrangler secret put QUIZ_TOKEN_KEY        # an `openssl rand -base64 32` value
wrangler secret put RESULT_TOKEN_SECRET   # a different one
npm run deploy
```

## The questions

The question bank in `src/questions.json` is curated offline from the gated
[`cais/hle`](https://huggingface.co/datasets/cais/hle) Hugging Face dataset —
questions, choices, and answers are used **verbatim**. The deployed Worker
never calls Hugging Face or agi.safe.ai at request time.

To refresh it:

1. Accept the dataset terms on [Hugging Face](https://huggingface.co/datasets/cais/hle)
2. `hf auth login` (or set a local HF token)
3. `pip3 install -U datasets`
4. `python3 scripts/build-questions.py`

Model comparison figures live in `src/models.ts`, sourced from
[Scale AI's leaderboard](https://labs.scale.com/leaderboard/humanitys_last_exam).
Update the `accuracy` values and `AS_OF` date as new scores are published.

## Credit

Questions are from **Humanity's Last Exam** by the Center for AI Safety & Scale
AI (MIT license). To cite one, reference its HLE `id` (and `author_name` where
present) alongside the dataset — e.g. *"HLE question
`66fcfe789608881c6aecde88`, contributed by Mohammad M, Humanity's Last Exam
(cais/hle)."*

```
@misc{phan2025humanitysexam,
      title={Humanity's Last Exam},
      author={Long Phan and others},
      year={2025},
      eprint={2501.14249},
      archivePrefix={arXiv},
      primaryClass={cs.LG},
      url={https://arxiv.org/abs/2501.14249}
}
```
