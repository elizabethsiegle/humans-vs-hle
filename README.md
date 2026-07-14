# Humans vs LLMs: Humanity's Last Exam

Can you beat LLMs on Humanity's Last Exam? A 10-question multiple-choice quiz
built from real [HLE](https://agi.safe.ai/) questions, with a simulated
comparison against real frontier-model benchmark accuracy and a persistent
human leaderboard. Runs entirely on Cloudflare Workers.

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
