// Public HLE site. (The cais/hle HuggingFace dataset is gated and 404s for
// visitors who haven't accepted its terms, so we don't link there.)
const HLE_URL = "https://lastexam.ai";

// A distinct, theme-friendly color per category so they're easy to scan and
// filter by. Unknown categories fall back to the paper color.
const CATEGORY_COLORS = {
  Math: "#b9f227",
  "Biology/Medicine": "#f9a8d4",
  Chemistry: "#7dd3fc",
  "Computer Science/AI": "#ffd166",
  Engineering: "#fdba74",
  "Humanities/Social Science": "#c4b5fd",
  Physics: "#5eead4",
  Other: "#e5e7eb",
};
const categoryColor = (c) => CATEGORY_COLORS[c] || "#e5e7eb";

let allQuestions = [];
let activeCategory = ""; // "" = all categories

// Preserve meaningful line breaks (grid puzzles, code) instead of collapsing them.
function setText(el, text) {
  el.textContent = text;
  if (text.includes("\n")) el.classList.add("preformatted");
}

async function init() {
  const res = await fetch("/api/questions");
  const { questions, benchmarkTotal } = await res.json();
  allQuestions = questions;

  const intro = document.getElementById("bank-intro");
  intro.innerHTML = "";
  intro.append(
    document.createTextNode(
      `These are the ${questions.length} multiple-choice questions the quiz draws from — a curated, plain-text slice of the ${benchmarkTotal.toLocaleString()}-question Humanity's Last Exam benchmark. Want the rest? `
    )
  );
  const link = document.createElement("a");
  link.href = HLE_URL;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "See the full benchmark at lastexam.ai ↗";
  intro.append(link);

  const byCategory = new Map();
  for (const q of questions) byCategory.set(q.category, (byCategory.get(q.category) ?? 0) + 1);

  const stats = document.getElementById("bank-stats");
  stats.hidden = false;
  stats.append(pill(`${questions.length} quiz questions`, "quiz"));
  stats.append(pill(`${benchmarkTotal.toLocaleString()} in the benchmark`, "benchmark"));

  renderCategoryChips(byCategory);

  document.getElementById("bank-search").addEventListener("input", render);
  render();
}

function pill(text, kind) {
  const el = document.createElement("span");
  el.className = `bank-pill bank-pill-${kind}`;
  el.textContent = text;
  return el;
}

// Clickable, color-coded category filters (plus an "All" chip).
function renderCategoryChips(byCategory) {
  const wrap = document.getElementById("bank-categories");
  wrap.innerHTML = "";

  const makeChip = (label, value, count, color) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "cat-chip";
    chip.dataset.value = value;
    if (color) chip.style.setProperty("--chip-color", color);
    chip.setAttribute("aria-pressed", String(value === activeCategory));
    if (value === activeCategory) chip.classList.add("active");

    const dot = document.createElement("span");
    dot.className = "cat-dot";
    if (color) dot.style.background = color;

    const name = document.createElement("span");
    name.textContent = label;

    const badge = document.createElement("span");
    badge.className = "cat-count";
    badge.textContent = String(count);

    if (color) chip.append(dot);
    chip.append(name, badge);
    chip.addEventListener("click", () => {
      activeCategory = value;
      for (const c of wrap.children) {
        const on = c.dataset.value === activeCategory;
        c.classList.toggle("active", on);
        c.setAttribute("aria-pressed", String(on));
      }
      render();
    });
    return chip;
  };

  wrap.append(makeChip("All", "", allQuestions.length, null));
  for (const category of [...byCategory.keys()].sort()) {
    wrap.append(makeChip(category, category, byCategory.get(category), categoryColor(category)));
  }
}

function currentFilter() {
  const query = document.getElementById("bank-search").value.trim().toLowerCase();
  return allQuestions.filter((q) => {
    if (activeCategory && q.category !== activeCategory) return false;
    if (!query) return true;
    const haystack = `${q.question} ${q.category} ${q.author ?? ""}`.toLowerCase();
    return haystack.includes(query);
  });
}

function render() {
  const rows = currentFilter();
  const list = document.getElementById("bank-list");
  list.innerHTML = "";

  for (const [i, q] of rows.entries()) {
    const card = document.createElement("details");
    card.className = "qcard";
    card.style.setProperty("--cat-color", categoryColor(q.category));

    const summary = document.createElement("summary");

    const top = document.createElement("div");
    top.className = "qcard-top";
    const badge = document.createElement("span");
    badge.className = "cat-badge";
    badge.style.background = categoryColor(q.category);
    badge.textContent = q.category;
    const num = document.createElement("span");
    num.className = "qcard-num";
    num.textContent = `#${i + 1}`;
    top.append(badge, num);

    const qtext = document.createElement("div");
    qtext.className = "qcard-q";
    setText(qtext, q.question);

    summary.append(top, qtext);
    card.append(summary);

    const body = document.createElement("div");
    body.className = "qcard-body";
    const ul = document.createElement("ul");
    ul.className = "bank-choices";
    for (const choice of q.choices) {
      const li = document.createElement("li");
      setText(li, `${choice.letter}. ${choice.text}`);
      ul.append(li);
    }
    body.append(ul);

    const meta = document.createElement("div");
    meta.className = "qcard-meta";
    meta.append(document.createTextNode(q.author ? `Contributed by ${q.author} · ` : ""));
    const cite = document.createElement("a");
    cite.href = HLE_URL;
    cite.target = "_blank";
    cite.rel = "noopener";
    cite.textContent = `HLE #${q.id.slice(0, 8)}… ↗`;
    meta.append(cite);
    body.append(meta);

    card.append(body);
    list.append(card);
  }

  const scope = activeCategory ? ` in ${activeCategory}` : "";
  document.getElementById("bank-count").textContent =
    `Showing ${rows.length} of ${allQuestions.length} questions${scope}`;
  document.getElementById("bank-empty").hidden = rows.length > 0;
}

init();
