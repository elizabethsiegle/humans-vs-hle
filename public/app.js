const views = {
  home: document.getElementById("view-home"),
  quiz: document.getElementById("view-quiz"),
  results: document.getElementById("view-results"),
  leaderboard: document.getElementById("view-leaderboard"),
};

const MAX_INCORRECT = 5; // the run ends when the player misses this many

let currentQuiz = null; // { token, questions }
let currentResult = null; // { comparison, resultToken, score, total }
// Run state, reset by loadQuiz().
let run = null; // { index, answers, correct, incorrect }

function showView(name) {
  for (const [key, el] of Object.entries(views)) {
    el.hidden = key !== name;
  }
}

// Some HLE questions/choices carry meaningful line breaks (grid puzzles, code
// snippets, step-by-step directions). Default whitespace handling collapses
// those into a single unreadable line, so mark multi-line text as preformatted.
function setText(el, text) {
  el.textContent = text;
  if (text.includes("\n")) el.classList.add("preformatted");
}

async function loadQuiz() {
  const res = await fetch("/api/quiz/new");
  currentQuiz = await res.json();
  run = { index: 0, answers: {}, correct: 0, incorrect: 0 };
  updateScoreboard();
  renderCurrentQuestion();
  showView("quiz");
}

function updateScoreboard() {
  document.getElementById("score-display").textContent = `Score: ${run.correct}`;
  document.getElementById(
    "score-misses"
  ).textContent = `Misses: ${run.incorrect} / ${MAX_INCORRECT}`;
}

// Render the single current question with fresh, selectable choices.
function renderCurrentQuestion() {
  const q = currentQuiz.questions[run.index];
  const form = document.getElementById("quiz-form");
  form.innerHTML = "";

  const block = document.createElement("div");
  block.className = "question-block";
  block.dataset.qid = q.id;

  const qnum = document.createElement("div");
  qnum.className = "qnum";
  qnum.textContent = `Question ${run.index + 1}`;
  block.appendChild(qnum);

  const category = document.createElement("div");
  category.className = "category";
  category.textContent = q.category;
  block.appendChild(category);

  const questionText = document.createElement("p");
  setText(questionText, q.question);
  block.appendChild(questionText);

  const submitBtn = document.getElementById("submit-answer-btn");
  for (const choice of q.choices) {
    const row = document.createElement("label");
    row.className = "choice-row";
    row.dataset.letter = choice.letter;

    const input = document.createElement("input");
    input.type = "radio";
    input.name = `question-${q.id}`;
    input.value = choice.letter;
    input.addEventListener("change", () => {
      submitBtn.disabled = false;
    });

    const label = document.createElement("span");
    setText(label, `${choice.letter}. ${choice.text}`);

    row.appendChild(input);
    row.appendChild(label);
    block.appendChild(row);
  }

  form.appendChild(block);

  document.getElementById("answer-feedback").hidden = true;
  submitBtn.hidden = false;
  submitBtn.disabled = true;
  document.getElementById("next-question-btn").hidden = true;
}

async function submitAnswer() {
  const q = currentQuiz.questions[run.index];
  const selected = document.querySelector(`input[name="question-${q.id}"]:checked`);
  if (!selected) return;
  const answer = selected.value;
  run.answers[q.id] = answer;

  const res = await fetch("/api/quiz/answer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: currentQuiz.token, id: q.id, answer }),
  });
  const { correct, correctAnswer } = await res.json();

  if (correct) run.correct += 1;
  else run.incorrect += 1;
  updateScoreboard();
  revealAnswer(q, answer, correct, correctAnswer);

  // The run ends on the 5th miss (or if the question pool is exhausted).
  // Correct answers never end it, so the score keeps climbing past 5.
  const gameOver = run.incorrect >= MAX_INCORRECT || run.index + 1 >= currentQuiz.questions.length;
  document.getElementById("submit-answer-btn").hidden = true;
  const nextBtn = document.getElementById("next-question-btn");

  if (gameOver) {
    // No "next question" on game over — go straight to the game-over screen
    // with the leaderboard entry form and standings.
    nextBtn.hidden = true;
    await finishQuiz();
  } else {
    nextBtn.hidden = false;
    nextBtn.textContent = "Next question";
  }
}

// Lock the choices and mark the chosen and correct rows after answering.
function revealAnswer(q, answer, correct, correctAnswer) {
  for (const row of document.querySelectorAll("#quiz-form .choice-row")) {
    const input = row.querySelector("input");
    input.disabled = true;
    const letter = row.dataset.letter;
    if (letter === correctAnswer) row.classList.add("choice-correct");
    if (letter === answer && !correct) row.classList.add("choice-wrong");
  }

  const feedback = document.getElementById("answer-feedback");
  feedback.className = correct ? "correct" : "incorrect";
  if (correct) {
    feedback.textContent = "Correct! ✓";
  } else {
    const correctText = q.choices.find((c) => c.letter === correctAnswer)?.text ?? "";
    feedback.textContent = `Incorrect ✗ — the answer was ${correctAnswer}. ${correctText}`;
  }
  feedback.hidden = false;
}

function advanceQuestion() {
  run.index += 1;
  renderCurrentQuestion();
}

async function finishQuiz() {
  const res = await fetch("/api/quiz/submit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: currentQuiz.token, answers: run.answers }),
  });
  currentResult = await res.json();
  renderResults();
  await loadLeaderboardInto("results-leaderboard-list");
  showView("results");
}

// Draw the two-bar "you vs the bots" comparison. Both bars share one 0→total
// scale, so their lengths are directly comparable. The model figure is a
// deterministic expected value (accuracy × total), so a shared result link
// always shows the same head-to-head.
function renderHeadToHead() {
  const { humanCorrect, modelsAverageCorrect } = currentResult.comparison;
  const total = currentResult.total;
  const container = document.getElementById("results-headtohead");
  const bars = container.querySelector(".h2h-bars");
  bars.innerHTML = "";

  const rows = [
    { cls: "h2h-you", label: "🧠 You", value: humanCorrect },
    { cls: "h2h-bots", label: "🤖 Frontier LLMs (avg)", value: modelsAverageCorrect },
  ];

  const pending = []; // [fill element, target width %] — set after a frame so the bar sweeps in
  for (const r of rows) {
    // Whole scores stay whole (7 / 10); the model average is fractional (4.0 / 10).
    const shown = Number.isInteger(r.value) ? String(r.value) : r.value.toFixed(1);

    const row = document.createElement("div");
    row.className = "h2h-row";

    const label = document.createElement("div");
    label.className = "h2h-label";
    const name = document.createElement("span");
    name.textContent = r.label;
    const val = document.createElement("span");
    val.className = "h2h-value";
    val.textContent = `${shown} / ${total}`;
    label.appendChild(name);
    label.appendChild(val);

    const track = document.createElement("div");
    track.className = "h2h-track";
    const fill = document.createElement("div");
    fill.className = `h2h-fill ${r.cls}`;
    fill.setAttribute("role", "img");
    fill.setAttribute("aria-label", `${r.label}: ${shown} out of ${total} correct`);
    const pct = total === 0 ? 0 : Math.max(0, Math.min(100, (r.value / total) * 100));
    pending.push([fill, pct]);
    track.appendChild(fill);

    row.appendChild(label);
    row.appendChild(track);
    bars.appendChild(row);
  }

  container.hidden = false;
  // Layout settles at width:0, then we set the real widths so the CSS width
  // transition animates the sweep. (Under prefers-reduced-motion the transition
  // is disabled globally, so the bars just appear at their final length.)
  requestAnimationFrame(() => {
    for (const [fill, pct] of pending) fill.style.width = `${pct}%`;
  });
}

function renderResults() {
  document.getElementById(
    "results-score"
  ).textContent = `Score: ${currentResult.score}`;

  const missed = currentResult.total - currentResult.score;
  document.getElementById("results-subtitle").textContent =
    missed >= MAX_INCORRECT
      ? `You answered ${currentResult.score} correctly before missing ${MAX_INCORRECT}. These are brutal — the bots struggle too.`
      : `You cleared all ${currentResult.total} questions with ${currentResult.score} correct — incredible.`;

  renderHeadToHead();

  const pct = currentResult.comparison.outperformPercent;
  const comparisonText =
    pct >= 0
      ? `On average, frontier models out-perform humans on this quiz by ${pct.toFixed(1)} percentage points.`
      : `On this quiz, you out-performed the average frontier model by ${Math.abs(pct).toFixed(1)} percentage points.`;
  document.getElementById("results-comparison").textContent = comparisonText;

  const breakdown = document.getElementById("results-breakdown");
  breakdown.innerHTML = "";
  for (const [i, q] of currentResult.questions.entries()) {
    const block = document.createElement("div");
    block.className = "question-block";

    const qnum = document.createElement("div");
    qnum.className = "qnum";
    qnum.textContent = `Question ${i + 1} of ${currentResult.questions.length}`;
    block.appendChild(qnum);

    const category = document.createElement("div");
    category.className = "category";
    category.textContent = q.category;
    block.appendChild(category);

    const questionText = document.createElement("p");
    setText(questionText, q.question);
    block.appendChild(questionText);

    const answered = q.yourAnswer != null;
    const yourAnswer = document.createElement("p");
    yourAnswer.className = q.correct ? "correct" : "incorrect";
    yourAnswer.textContent = answered
      ? `Your answer: ${q.yourAnswer} ${q.correct ? "✓" : "✗"}`
      : "You didn't answer this question ✗";
    block.appendChild(yourAnswer);

    if (!q.correct) {
      const correctAnswer = document.createElement("p");
      correctAnswer.className = "muted-answer";
      correctAnswer.textContent = `Correct answer: ${q.correctAnswer}`;
      block.appendChild(correctAnswer);
    }

    const cite = document.createElement("a");
    cite.className = "attribution";
    cite.href = "https://lastexam.ai";
    cite.target = "_blank";
    cite.rel = "noopener";
    const shortId = q.id.length > 10 ? `${q.id.slice(0, 8)}…` : q.id;
    cite.title = `Humanity's Last Exam question ${q.id}`;
    cite.textContent = q.author
      ? `HLE #${shortId} · contributed by ${q.author} ↗`
      : `HLE #${shortId} ↗`;
    block.appendChild(cite);

    breakdown.appendChild(block);
  }

  const shareUrl = `${location.origin}/?r=${encodeURIComponent(currentResult.resultToken)}`;
  const plural = currentResult.score === 1 ? "" : "s";
  document.getElementById(
    "share-text"
  ).value = `I got ${currentResult.score} question${plural} right on Humanity's Last Exam before missing ${MAX_INCORRECT}. Can you beat LLMs? ${shareUrl}`;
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
  // Refresh the standings shown on the game-over screen to include the entry.
  if (res.ok) await loadLeaderboardInto("results-leaderboard-list");
}

// Fetch the leaderboard and render it into the given <ol> by id.
async function loadLeaderboardInto(listId) {
  const res = await fetch("/api/leaderboard");
  const { entries } = await res.json();
  const list = document.getElementById(listId);
  list.innerHTML = "";
  for (const entry of entries) {
    const item = document.createElement("li");
    item.textContent = `${entry.nickname} — ${entry.score} correct`;
    list.appendChild(item);
  }
}

async function loadLeaderboard() {
  await loadLeaderboardInto("leaderboard-list");
  showView("leaderboard");
}

async function copyShareText() {
  const text = document.getElementById("share-text").value;
  await navigator.clipboard.writeText(text);
}

document.getElementById("start-quiz-btn").addEventListener("click", loadQuiz);
document.getElementById("view-leaderboard-btn").addEventListener("click", loadLeaderboard);
document.getElementById("submit-answer-btn").addEventListener("click", submitAnswer);
document.getElementById("next-question-btn").addEventListener("click", advanceQuestion);
document.getElementById("add-to-leaderboard-btn").addEventListener("click", addToLeaderboard);
document.getElementById("copy-share-btn").addEventListener("click", copyShareText);
document.getElementById("retake-quiz-btn").addEventListener("click", loadQuiz);
document.getElementById("leaderboard-back-btn").addEventListener("click", () => showView("home"));

const urlParams = new URLSearchParams(location.search);
if (urlParams.has("r")) {
  showView("home");
}
