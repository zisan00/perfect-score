/* =====================================================
   VOCAB BLITZ (Kahoot-style quiz) - IELTS
   Requires vocab-quiz-data.js (IELTS_VOCAB) loaded first.
   ===================================================== */

(function () {
  const TIME_LIMIT = 20;
  const HARD_WORDS_KEY = "ps_hard_words_ielts";
  const SHAPES = ["▲", "◆", "●", "■"];
  const TILE_COLORS = ["#7A1F2B", "#111111", "#A8445A", "#4A4A4A"];
  const TYPES = ["def", "word", "syn", "blank"];
  const WORDS = window.IELTS_VOCAB || [];

  const app = document.getElementById("quizApp");
  let state = {};
  let timerId = null;

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildQuestions(count) {
    return shuffle(WORDS)
      .slice(0, Math.min(count, WORDS.length))
      .map((item) => {
        const type = TYPES[Math.floor(Math.random() * TYPES.length)];
        const samePos = WORDS.filter((w) => w.w !== item.w && w.pos === item.pos);
        const otherPos = WORDS.filter((w) => w.w !== item.w && w.pos !== item.pos);
        const distractors = shuffle(samePos).concat(shuffle(otherPos)).slice(0, 3);
        const field = type === "def" ? "def" : type === "syn" ? "syn" : "w";
        const options = shuffle([item, ...distractors]).map((o) => ({ text: o[field], correct: o.w === item.w }));
        const meta = {
          def: ["What does this word mean?", item.w],
          word: ["Which word matches this meaning?", item.def],
          syn: ["Choose the closest synonym", item.w],
          blank: ["Fill in the blank", item.ex],
        }[type];
        return { item, type, label: meta[0], prompt: meta[1], options };
      });
  }

  function saveHardWords(words) {
    try {
      const existing = JSON.parse(localStorage.getItem(HARD_WORDS_KEY) || "[]");
      localStorage.setItem(HARD_WORDS_KEY, JSON.stringify(Array.from(new Set([...existing, ...words]))));
    } catch (e) {
      /* storage unavailable */
    }
  }

  function rankTitle(acc) {
    if (acc >= 0.9) return "Band 9 Vocabulary";
    if (acc >= 0.75) return "Band 8 Territory";
    if (acc >= 0.6) return "Solid Band 7";
    if (acc >= 0.4) return "Getting There";
    return "Keep Practising";
  }

  /* ---------- Screens ---------- */

  function lobby() {
    clearInterval(timerId);
    const count = state.count || 10;
    app.innerHTML = `
      <div class="psk-card psk-center">
        <div class="psk-badge">IELTS</div>
        <h2 class="psk-title">Vocab Blitz</h2>
        <p class="psk-sub">Answer fast. Faster correct answers earn more points, and streaks add bonus points.</p>
        <div class="psk-count">
          ${[10, 20, 30].map((n) => `<button class="psk-chip ${n === count ? "on" : ""}" data-n="${n}">${n} questions</button>`).join("")}
        </div>
        <button class="psk-primary" id="pskStart">Start</button>
      </div>`;
    app.querySelectorAll(".psk-chip").forEach((b) =>
      b.addEventListener("click", () => {
        state.count = Number(b.dataset.n);
        lobby();
      })
    );
    document.getElementById("pskStart").addEventListener("click", start);
  }

  function start() {
    state = {
      count: state.count || 10,
      questions: buildQuestions(state.count || 10),
      index: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      answers: [],
    };
    countdown(3);
  }

  function countdown(n) {
    app.innerHTML = `<div class="psk-ready"><div class="psk-ready-num">${n || "Go!"}</div></div>`;
    if (n === 0) setTimeout(showQuestion, 600);
    else setTimeout(() => countdown(n - 1), 700);
  }

  function promptHtml(q) {
    if (q.type === "blank") return esc(q.prompt).split("___").join('<span class="psk-blank">______</span>');
    return esc(q.prompt);
  }

  function gameShell(q, revealHtml) {
    const s = state;
    return `
      <div class="psk-game">
        <div class="psk-top">
          <span>${s.index + 1} / ${s.questions.length}</span>
          <span class="psk-score">${s.score.toLocaleString()} pts</span>
          ${s.streak >= 2 ? `<span class="psk-streak">🔥 ${s.streak}</span>` : ""}
        </div>
        <div class="psk-timer"><div class="psk-timer-fill" id="pskFill" style="width:${revealHtml ? 0 : 100}%"></div></div>
        <div class="psk-question">
          <div class="psk-label">${q.label}</div>
          <div class="psk-prompt ${q.type === "def" || q.type === "syn" ? "big" : ""}">${promptHtml(q)}</div>
          ${revealHtml ? "" : `<div class="psk-seconds" id="pskSec">${TIME_LIMIT}</div>`}
        </div>
        <div class="psk-grid">
          ${q.options
            .map((o, i) => {
              let cls = "";
              let mark = "";
              if (revealHtml) {
                if (o.correct) { cls = "correct"; mark = '<span class="psk-mark">✓</span>'; }
                else if (i === s.selected) { cls = "wrong"; mark = '<span class="psk-mark">✕</span>'; }
                else cls = "dim";
              }
              return `<button class="psk-tile ${cls}" data-i="${i}" style="background:${TILE_COLORS[i]}" ${revealHtml ? "disabled" : ""}>
                <span class="psk-shape">${SHAPES[i]}</span><span class="psk-opt">${esc(o.text)}</span>${mark}</button>`;
            })
            .join("")}
        </div>
        ${revealHtml || ""}
      </div>`;
  }

  function showQuestion() {
    const q = state.questions[state.index];
    state.selected = null;
    state.answered = false;
    app.innerHTML = gameShell(q, null);
    app.querySelectorAll(".psk-tile").forEach((b) => b.addEventListener("click", () => answer(Number(b.dataset.i))));
    state.startTime = performance.now();
    const fill = document.getElementById("pskFill");
    const sec = document.getElementById("pskSec");
    clearInterval(timerId);
    timerId = setInterval(() => {
      const left = TIME_LIMIT - (performance.now() - state.startTime) / 1000;
      if (left <= 0) return answer(null);
      fill.style.width = (left / TIME_LIMIT) * 100 + "%";
      sec.textContent = Math.ceil(left);
    }, 100);
  }

  function answer(optIndex) {
    if (state.answered) return;
    state.answered = true;
    clearInterval(timerId);
    const q = state.questions[state.index];
    const elapsed = Math.min((performance.now() - state.startTime) / 1000, TIME_LIMIT);
    const correct = optIndex !== null && q.options[optIndex].correct;
    state.streak = correct ? state.streak + 1 : 0;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const points = correct ? Math.round(1000 * (1 - elapsed / TIME_LIMIT / 2)) : 0;
    const bonus = correct ? Math.min(state.streak - 1, 5) * 100 : 0;
    state.score += points + bonus;
    state.selected = optIndex;
    state.answers.push({ word: q.item.w, correct, time: elapsed });

    const head = correct ? "Correct!" : optIndex === null ? "Time's up!" : "Incorrect";
    const last = state.index + 1 >= state.questions.length;
    const reveal = `
      <div class="psk-feedback ${correct ? "good" : "bad"}">
        <div class="psk-fb-head">${head}
          ${correct ? `<span class="psk-gain">+${points}${bonus ? ` +${bonus} streak` : ""}</span>` : ""}
        </div>
        <div class="psk-fb-word"><b>${esc(q.item.w)}</b> (${q.item.pos}): ${esc(q.item.def)}. Synonym: ${esc(q.item.syn)}.</div>
        <button class="psk-primary light" id="pskNext">${last ? "See results" : "Next"}</button>
      </div>`;
    app.innerHTML = gameShell(q, reveal);
    document.getElementById("pskNext").addEventListener("click", () => {
      if (last) return results();
      state.index++;
      showQuestion();
    });
  }

  function results() {
    const a = state.answers;
    const correct = a.filter((x) => x.correct).length;
    const acc = a.length ? correct / a.length : 0;
    const avg = a.length ? a.reduce((s, x) => s + x.time, 0) / a.length : 0;
    const missed = a.filter((x) => !x.correct).map((x) => x.word);
    saveHardWords(missed);

    app.innerHTML = `
      <div class="psk-card psk-center">
        <div class="psk-badge">Final score</div>
        <div class="psk-final">${state.score.toLocaleString()}</div>
        <div class="psk-rank">${rankTitle(acc)}</div>
        <div class="psk-podium">
          <div class="psk-pod"><b>${correct}/${a.length}</b><span>Correct</span></div>
          <div class="psk-pod tall"><b>${Math.round(acc * 100)}%</b><span>Accuracy</span></div>
          <div class="psk-pod"><b>${state.bestStreak}</b><span>Best streak</span></div>
        </div>
        <p class="psk-sub">Average answer time: ${avg.toFixed(1)}s</p>
        ${missed.length ? `
          <div class="psk-missed">
            <div class="psk-label">Words to review</div>
            <div class="psk-missed-list">${missed.map((w) => `<span class="psk-pill">${esc(w)}</span>`).join("")}</div>
          </div>` : ""}
        <div class="psk-actions">
          <button class="psk-primary" id="pskAgain">Play again</button>
          <button class="psk-ghost" id="pskLobby">Change length</button>
        </div>
      </div>`;
    document.getElementById("pskAgain").addEventListener("click", start);
    document.getElementById("pskLobby").addEventListener("click", lobby);
  }

  if (app) lobby();
})();
