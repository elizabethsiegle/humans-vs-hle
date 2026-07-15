// Public HLE site. (The cais/hle HuggingFace dataset is gated and 404s for
// visitors who haven't accepted its terms, so we don't link there.)
const HLE_URL = "https://lastexam.ai";

let allQuestions = [];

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

  const stats = document.getElementById("bank-stats");
  const byCategory = new Map();
  for (const q of questions) byCategory.set(q.category, (byCategory.get(q.category) ?? 0) + 1);
  stats.hidden = false;
  stats.append(pill(`${questions.length} quiz questions`, "quiz"));
  stats.append(pill(`${benchmarkTotal.toLocaleString()} in the benchmark`, "benchmark"));

  const select = document.getElementById("bank-category");
  for (const category of [...byCategory.keys()].sort()) {
    const opt = document.createElement("option");
    opt.value = category;
    opt.textContent = `${category} (${byCategory.get(category)})`;
    select.append(opt);
  }

  document.getElementById("bank-search").addEventListener("input", render);
  select.addEventListener("change", render);
  render();
}

function pill(text, kind) {
  const el = document.createElement("span");
  el.className = `bank-pill bank-pill-${kind}`;
  el.textContent = text;
  return el;
}

function currentFilter() {
  const query = document.getElementById("bank-search").value.trim().toLowerCase();
  const category = document.getElementById("bank-category").value;
  return allQuestions.filter((q) => {
    if (category && q.category !== category) return false;
    if (!query) return true;
    const haystack = `${q.question} ${q.category} ${q.author ?? ""}`.toLowerCase();
    return haystack.includes(query);
  });
}

function render() {
  const rows = currentFilter();
  const tbody = document.getElementById("bank-tbody");
  tbody.innerHTML = "";

  for (const [i, q] of rows.entries()) {
    const tr = document.createElement("tr");

    const num = document.createElement("td");
    num.className = "bank-num";
    num.textContent = String(i + 1);
    tr.append(num);

    const cat = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "category";
    badge.textContent = q.category;
    cat.append(badge);
    tr.append(cat);

    const qcell = document.createElement("td");
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    setText(summary, q.question);
    details.append(summary);
    const ul = document.createElement("ul");
    ul.className = "bank-choices";
    for (const choice of q.choices) {
      const li = document.createElement("li");
      setText(li, `${choice.letter}. ${choice.text}`);
      ul.append(li);
    }
    details.append(ul);
    const cite = document.createElement("a");
    cite.className = "attribution";
    cite.href = HLE_URL;
    cite.target = "_blank";
    cite.rel = "noopener";
    cite.textContent = `HLE #${q.id.slice(0, 8)}… ↗`;
    details.append(cite);
    qcell.append(details);
    tr.append(qcell);

    const author = document.createElement("td");
    author.className = "bank-author";
    author.textContent = q.author || "—";
    tr.append(author);

    tbody.append(tr);
  }

  document.getElementById("bank-count").textContent = `Showing ${rows.length} of ${allQuestions.length} questions`;
  document.getElementById("bank-empty").hidden = rows.length > 0;
  document.getElementById("bank-table").hidden = rows.length === 0;
}

init();
