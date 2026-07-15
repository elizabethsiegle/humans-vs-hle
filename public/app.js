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
