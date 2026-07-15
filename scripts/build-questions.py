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
                "author": (row["author_name"] or "").strip(),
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
