/* Kanji 320 Kotoba Quiz — flashcards + multiple choice, sets of 10 in book order.
   Data: window.KANJI_DATA from data/kanji-data.js (MLC Basic Kanji 320).
   No typing: tap to answer. Progress lives in localStorage only. */
(function () {
  "use strict";

  var DATA = window.KANJI_DATA;
  if (!DATA || !DATA.entries) return;
  var ENTRIES = DATA.entries;
  var BY_N = {};
  ENTRIES.forEach(function (e) { BY_N[e.n] = e; });

  var SET_SIZE = 10;
  var SET_COUNT = Math.ceil(ENTRIES.length / SET_SIZE); // 32
  var STORE_KEY = "n54kotobakanjiquiz-v1";

  /* ---------- state ---------- */
  var state = loadState();
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === "object") {
          s.sets = s.sets || {};
          s.missed = Array.isArray(s.missed) ? s.missed.filter(function (n) { return BY_N[n]; }) : [];
          return s;
        }
      }
    } catch (e) { /* private mode etc. — run unpersisted */ }
    return { sets: {}, missed: [] };
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function markMissed(n) {
    if (state.missed.indexOf(n) === -1) { state.missed.push(n); state.missed.sort(function (a, b) { return a - b; }); }
    saveState();
  }
  function markKnown(n) {
    var i = state.missed.indexOf(n);
    if (i !== -1) { state.missed.splice(i, 1); saveState(); }
  }
  function setState(id) {
    if (!state.sets[id]) state.sets[id] = {};
    return state.sets[id];
  }

  /* ---------- helpers ---------- */
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function readingsOf(e) { return (e.kun || []).concat(e.on || []); }
  function allReadingTexts(e) {
    return readingsOf(e).map(function (r) { return r.t; });
  }
  function primaryReading(e) {
    var rs = readingsOf(e);
    var unstarred = rs.filter(function (r) { return !r.s; });
    var pick = unstarred[0] || rs[0];
    return pick ? pick.t : "";
  }
  function sentenceHTML(v) {
    if (!v || !v.sentences || !v.sentences.length) return "";
    var s = v.sentences[0];
    return '<div class="k-sent">' + (s.ruby || esc(s.jp)) +
      (s.en ? '<div class="k-en">' + esc(s.en) + "</div>" : "") + "</div>";
  }

  /* ---------- views ---------- */
  var VIEWS = ["view-home", "view-mode", "view-flash", "view-quiz", "view-result"];
  function showView(id) {
    VIEWS.forEach(function (v) { document.getElementById(v).hidden = v !== id; });
    try { window.scrollTo(0, 0); } catch (e) { /* headless DOM has no scroll */ }
  }

  /* deck: {kind:"set", id} | {kind:"review"} — entries resolved at open time */
  var deck = null;
  function deckEntries(d) {
    if (d.kind === "review") {
      return state.missed.map(function (n) { return BY_N[n]; }).filter(Boolean);
    }
    var start = (d.id - 1) * SET_SIZE;
    return ENTRIES.slice(start, start + SET_SIZE);
  }
  function deckTitle(d) {
    return d.kind === "review" ? "Review missed" : "Set " + d.id;
  }

  /* ---------- home ---------- */
  function setChip(id) {
    var start = (id - 1) * SET_SIZE;
    var list = ENTRIES.slice(start, start + SET_SIZE);
    var st = state.sets[id] || {};
    var missedHere = list.filter(function (e) { return state.missed.indexOf(e.n) !== -1; }).length;
    var btn = document.createElement("button");
    btn.className = "chip" + (st.quizBest === SET_SIZE || st.flashDone ? " is-done" : "");
    btn.dataset.set = String(id);
    var stateText = st.quizBest ? "Best " + st.quizBest + "/10" : (st.flashDone ? "Learned" : "");
    btn.innerHTML =
      '<span class="chip-num">' + id + "</span>" +
      '<span class="chip-range">' + list.length + " kanji</span>" +
      '<span class="chip-state">' + esc(stateText) + "</span>" +
      (missedHere ? '<span class="miss-badge">' + missedHere + "</span>" : "");
    btn.addEventListener("click", function () { openMode({ kind: "set", id: id }); });
    return btn;
  }
  function renderHome() {
    var n5 = $("#sets-n5"), n4 = $("#sets-n4");
    n5.innerHTML = ""; n4.innerHTML = "";
    for (var id = 1; id <= SET_COUNT; id++) {
      (id <= 12 ? n5 : n4).appendChild(setChip(id));
    }
    var hasMissed = state.missed.length > 0;
    $("#btn-review").hidden = !hasMissed;
    if (hasMissed) $("#review-count").textContent = state.missed.length + " kanji";
    showView("view-home");
  }

  /* ---------- mode chooser ---------- */
  function openMode(d) {
    deck = d;
    deck._entries = deckEntries(d);
    $("#mode-title").textContent = deckTitle(d);
    var lo = deck._entries.length ? deck._entries[0].n : "";
    var hi = deck._entries.length ? deck._entries[deck._entries.length - 1].n : "";
    $("#mode-sub").textContent = d.kind === "review"
      ? deck._entries.length + " missed kanji, in book order"
      : "kanji " + lo + "–" + hi + " · " + deck._entries.map(function (e) { return e.kanji; }).join(" ");
    $("#mode-kanji").textContent = deck._entries.map(function (e) { return e.kanji; }).join(" ");
    var best = "";
    if (d.kind === "set") {
      var st = state.sets[d.id] || {};
      if (st.quizBest) best = "Best quiz so far: " + st.quizBest + " / " + deck._entries.length;
      else if (st.flashDone) best = "Flashcards finished — try the quiz!";
    }
    $("#mode-best").textContent = best;
    showView("view-mode");
  }

  /* ---------- flashcards ---------- */
  var flashQueue = [], flashFlipped = false, flashKnown = 0, lastMode = null;
  function startFlashcards() {
    lastMode = "flash";
    flashQueue = deck._entries.slice();
    flashKnown = 0;
    flashFlipped = false;
    $("#flash-title").textContent = deckTitle(deck);
    showView("view-flash");
    renderFlashCard();
  }
  function flashBackHTML(e) {
    var html = '<div class="readings">';
    if (e.kun && e.kun.length) html += "<p><span class=\"label\">Kun</span> " +
      e.kun.map(function (r) { return '<span class="reading-ja">' + esc(r.t) + "</span>"; }).join("、") + "</p>";
    if (e.on && e.on.length) html += "<p><span class=\"label\">On</span> " +
      e.on.map(function (r) { return '<span class="reading-ja">' + esc(r.t) + "</span>"; }).join("、") + "</p>";
    html += "</div>";
    html += '<p class="flash-meaning">' + esc(e.meaning) + "</p>";
    if (e.vocab && e.vocab.length) {
      html += '<ul class="kotoba">' + e.vocab.map(function (v) {
        return "<li><span class=\"k-word\">" + esc(v.w) + "</span>" +
          '<span class="k-reading">' + esc(v.r) + "</span>" +
          '<span class="k-gloss">' + esc(v.g) + "</span>" + sentenceHTML(v) + "</li>";
      }).join("") + "</ul>";
    } else {
      html += '<p class="muted">No kotoba listed for this kanji in the source.</p>';
    }
    return html;
  }
  function renderFlashCard() {
    if (!flashQueue.length) { finishFlashcards(); return; }
    var e = flashQueue[0];
    flashFlipped = false;
    $("#flash-badge").textContent = "#" + e.n + " · " + e.level;
    $("#flash-kanji").textContent = e.kanji;
    $("#flash-front").hidden = false;
    var back = $("#flash-back");
    back.hidden = true;
    back.innerHTML = flashBackHTML(e);
    $("#flash-actions").hidden = true;
    $("#flash-hint").hidden = false;
    $("#flash-progress").textContent = flashKnown + " known · " + flashQueue.length + " left";
  }
  function flipFlashCard() {
    if (flashFlipped || !flashQueue.length) return;
    flashFlipped = true;
    $("#flash-front").hidden = true;
    $("#flash-back").hidden = false;
    $("#flash-actions").hidden = false;
    $("#flash-hint").hidden = true;
  }
  function flashKnow() {
    var e = flashQueue.shift();
    if (e) { markKnown(e.n); flashKnown++; }
    renderFlashCard();
  }
  function flashDontKnow() {
    var e = flashQueue.shift();
    if (e) { markMissed(e.n); flashQueue.push(e); }
    renderFlashCard();
  }
  function finishFlashcards() {
    if (deck.kind === "set") { setState(deck.id).flashDone = true; saveState(); }
    showResult(deckTitle(deck) + " — flashcards done",
      '<p class="score">' + flashKnown + " known</p>" +
      (state.missed.length
        ? '<p class="muted">You still have ' + state.missed.length + " kanji in Review missed.</p>"
        : '<p class="muted">Nothing missed — nice.</p>'));
  }

  /* ---------- multiple-choice quiz ---------- */
  var quiz = null;
  function distractorPool(pool, entry, texts, forbidden) {
    var seen = {}, out = [];
    forbidden.forEach(function (t) { seen[t] = true; });
    shuffle(pool).forEach(function (item) {
      if (out.length >= 3) return;
      var t = texts(item);
      if (t && !seen[t]) { seen[t] = true; out.push(t); }
    });
    return out;
  }
  function fillDistractors(poolEntries, entry, texts, forbidden) {
    var out = distractorPool(poolEntries, entry, texts, forbidden);
    if (out.length < 3) out = out.concat(distractorPool(ENTRIES, entry, texts, forbidden.concat(out)).slice(0, 3 - out.length));
    return out.slice(0, 3);
  }
  function explainHTML(e, vocabItem) {
    var html = "";
    var rs = allReadingTexts(e);
    if (rs.length) html += "<p>" + esc(e.kanji) + " — " + esc(rs.join("、")) + " · " + esc(e.meaning) + "</p>";
    if (vocabItem) {
      html += "<p><strong>" + esc(vocabItem.w) + "</strong>（" + esc(vocabItem.r) + "）— " + esc(vocabItem.g) + "</p>" +
        sentenceHTML(vocabItem);
    }
    return html;
  }
  function buildQuestions(entries) {
    return entries.map(function (e) {
      var types = ["meaning"];
      if (readingsOf(e).length) types.push("reading");
      if (e.vocab && e.vocab.length) types.push("kotoba");
      var type = types[Math.floor(Math.random() * types.length)];
      if (type === "reading") {
        var correct = primaryReading(e);
        var ds = fillDistractors(entries, e, primaryReading, allReadingTexts(e).concat([correct]));
        return { entry: e, type: type, prompt: e.kanji, promptSub: "kanji #" + e.n,
          kind: "Choose the reading", correct: correct, choices: shuffle([correct].concat(ds)) };
      }
      if (type === "kotoba") {
        var v = e.vocab[Math.floor(Math.random() * e.vocab.length)];
        var poolTexts = function (x) {
          if (!x.vocab || !x.vocab.length) return "";
          return x.vocab[Math.floor(Math.random() * x.vocab.length)].g;
        };
        var kds = fillDistractors(entries, e, poolTexts, [v.g]);
        return { entry: e, type: type, vocab: v, prompt: v.w, promptSub: "kotoba for #" + e.n + " " + e.kanji,
          kind: "What does this kotoba mean?", correct: v.g, choices: shuffle([v.g].concat(kds)) };
      }
      var mds = fillDistractors(entries, e, function (x) { return x.meaning; }, [e.meaning]);
      return { entry: e, type: type, prompt: e.kanji, promptSub: "kanji #" + e.n,
        kind: "Choose the meaning", correct: e.meaning, choices: shuffle([e.meaning].concat(mds)) };
    });
  }
  function startQuiz() {
    lastMode = "quiz";
    quiz = { questions: shuffle(buildQuestions(deck._entries)), idx: 0, score: 0, missed: [] };
    $("#quiz-title").textContent = deckTitle(deck);
    showView("view-quiz");
    renderQuestion();
  }
  function renderQuestion() {
    if (quiz.idx >= quiz.questions.length) { finishQuiz(); return; }
    var q = quiz.questions[quiz.idx];
    $("#quiz-progress").textContent = "Q " + (quiz.idx + 1) + " / " + quiz.questions.length +
      (quiz.score ? " · " + quiz.score + " correct" : "");
    $("#quiz-kind").textContent = q.kind;
    $("#quiz-prompt").innerHTML = esc(q.prompt) +
      '<span class="prompt-sub">' + esc(q.promptSub) + "</span>";
    var box = $("#quiz-choices");
    box.innerHTML = "";
    q.choices.forEach(function (c) {
      var b = document.createElement("button");
      b.className = "choice";
      b.textContent = c;
      b.dataset.correct = c === q.correct ? "true" : "false";
      b.addEventListener("click", function () { answerQuestion(q, b); });
      box.appendChild(b);
    });
    var fb = $("#quiz-feedback");
    fb.hidden = true; fb.innerHTML = "";
    $("#btn-quiz-next").hidden = true;
  }
  function answerQuestion(q, btn) {
    var right = btn.dataset.correct === "true";
    var buttons = $("#quiz-choices").querySelectorAll(".choice");
    buttons.forEach(function (b) {
      b.disabled = true;
      if (b.dataset.correct === "true") b.classList.add("is-correct");
      else if (b === btn) b.classList.add("is-wrong");
    });
    if (right) {
      quiz.score++;
      markKnown(q.entry.n);
    } else {
      markMissed(q.entry.n);
      if (quiz.missed.indexOf(q.entry.n) === -1) quiz.missed.push(q.entry.n);
    }
    var fb = $("#quiz-feedback");
    fb.innerHTML = '<span class="fb-verdict ' + (right ? "ok" : "no") + '">' +
      (right ? "Correct" : "Not quite") + '</span><div class="fb-explain">' +
      explainHTML(q.entry, q.vocab) + "</div>";
    fb.hidden = false;
    var next = $("#btn-quiz-next");
    next.textContent = quiz.idx + 1 >= quiz.questions.length ? "See results" : "Next";
    next.hidden = false;
  }
  function finishQuiz() {
    var total = quiz.questions.length;
    if (deck.kind === "set") {
      var st = setState(deck.id);
      st.quizBest = Math.max(st.quizBest || 0, quiz.score);
      saveState();
    }
    var missedKanji = quiz.missed.map(function (n) { return BY_N[n].kanji; }).join(" ");
    showResult(deckTitle(deck) + " — quiz",
      '<p class="score">' + quiz.score + " / " + total + "</p>" +
      (deck.kind === "set" ? '<p class="muted">Best: ' + state.sets[deck.id].quizBest + " / " + total + "</p>" : "") +
      (missedKanji ? '<p class="missed">Missed: ' + esc(missedKanji) + "</p>" : '<p class="muted">Perfect round.</p>'));
  }

  /* ---------- results ---------- */
  function showResult(title, bodyHTML) {
    $("#result-title").textContent = title;
    $("#result-body").innerHTML = bodyHTML;
    $("#btn-result-review").hidden = state.missed.length === 0;
    showView("view-result");
  }

  /* ---------- wiring ---------- */
  function goHome() { renderHome(); }

  document.querySelectorAll("[data-home]").forEach(function (b) {
    b.addEventListener("click", goHome);
  });
  $("#btn-review").addEventListener("click", function () { openMode({ kind: "review" }); });
  $("#btn-reset").addEventListener("click", function () {
    if (window.confirm("Reset all progress and the missed list?")) {
      state = { sets: {}, missed: [] };
      saveState();
      renderHome();
    }
  });
  $("#btn-start-flash").addEventListener("click", startFlashcards);
  $("#btn-start-quiz").addEventListener("click", startQuiz);
  $("#flash-card").addEventListener("click", flipFlashCard);
  $("#btn-know").addEventListener("click", flashKnow);
  $("#btn-dunno").addEventListener("click", flashDontKnow);
  $("#btn-quiz-next").addEventListener("click", function () {
    if (!quiz) return;
    quiz.idx++;
    renderQuestion();
  });
  $("#btn-result-again").addEventListener("click", function () {
    if (!deck) return;
    deck._entries = deckEntries(deck);
    if (lastMode === "quiz") startQuiz(); else startFlashcards();
  });
  $("#btn-result-review").addEventListener("click", function () { openMode({ kind: "review" }); });

  renderHome();
})();
