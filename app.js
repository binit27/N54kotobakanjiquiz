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
  var BY_KANJI = {};
  ENTRIES.forEach(function (e) { BY_KANJI[e.kanji] = e; });

  /* Every kotoba in the dataset, deduped by word+reading. A word may be
     filed under only one of its kanji (e.g. tegami under kami, not te),
     so quiz eligibility searches this pool by word content. */
  var ALL_VOCAB = [];
  (function () {
    var seen = {};
    ENTRIES.forEach(function (e) {
      (e.vocab || []).forEach(function (v) {
        var key = v.w + "\u0000" + v.r;
        if (!seen[key]) { seen[key] = true; ALL_VOCAB.push(v); }
      });
    });
  })();

  /* Kanji marked ◆ (diamond) in the MLC book: not necessary for JLPT N5/N4
     preparation (56 kanji, derived from mlckanji.md where ◆ precedes the
     kanji it marks). Excluded from vocab-kanji inclusion; head entries in
     the 320 are unaffected. */
  var DIAMOND_KANJI = String.fromCharCode(0x8a95,0x5fd9,0x5bcc,0x58eb,0x7a93,0x7d66,0x5f53,0x6b73,0x6027,0x5931,0x793c,0x969b,0x95a2,0x5104,0x6d17,0x6700,0x679a,0x7533,0x8b70,0x8449,0x6563,0x6e2f,0x80fd,0x914d,0x71b1,0x5316,0x6cd5,0x6388,0x7531,0x7121,0x4e73,0x8c5a,0x756a,0x99d0,0x9707,0x7f8e,0x8853,0x4fe1,0x53f7,0x5c04,0x5438,0x9000,0x5bbf,0x80b2,0x4e88,0x5fa9,0x5cb8,0x52d9,0x75db,0x5352,0x7d1a,0x4ed8,0x5ff5,0x6cca,0x6fef,0x5371);
  function isDiamond(ch) { return DIAMOND_KANJI.indexOf(ch) !== -1; }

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
    var perfect = st.quizBestTotal ? st.quizBest === st.quizBestTotal : st.quizBest === SET_SIZE;
    btn.className = "chip" + (perfect || st.flashDone ? " is-done" : "");
    btn.dataset.set = String(id);
    var stateText = st.quizBest ? "Best " + st.quizBest + "/" + (st.quizBestTotal || SET_SIZE) : (st.flashDone ? "Learned" : "");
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
  /* Kanji beyond a deck's own entries that appear inside vocab filed under
     those entries (the book's per-kanji word lists), in book order.
     Diamond kanji are excluded. */
  function setVocabKanji(entries) {
    var own = {}, seen = {}, out = [];
    entries.forEach(function (e) { own[e.kanji] = true; });
    entries.forEach(function (e) {
      (e.vocab || []).forEach(function (v) {
        v.w.split("").forEach(function (ch) {
          if (BY_KANJI[ch] && !own[ch] && !isDiamond(ch) && !seen[ch]) {
            seen[ch] = true; out.push(BY_KANJI[ch]);
          }
        });
      });
    });
    out.sort(function (a, b) { return a.n - b.n; });
    return out;
  }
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
      if (st.quizBest) best = "Best quiz so far: " + st.quizBest + " / " + (st.quizBestTotal || deck._entries.length);
      else if (st.flashDone) best = "Flashcards finished — try the quiz!";
    }
    $("#mode-best").textContent = best;
    var extraKanji = d.kind === "set" ? setVocabKanji(deck._entries) : [];
    var vocabEl = $("#mode-vocab");
    vocabEl.hidden = !extraKanji.length;
    vocabEl.textContent = extraKanji.length
      ? "In this set's words: " + extraKanji.map(function (c) {
          return c.kanji + " " + primaryReading(c) + " " + c.meaning;
        }).join(" · ")
      : "";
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
  function hasKanji(s) { return /[\u3400-\u4DBF\u4E00-\u9FFF]/.test(s); }
  /* A vocab word usable as a quiz prompt: written with kanji, more than one
     character, and not already spelled out in kana. */
  function usableVocab(v) {
    return Boolean(v && v.w && v.r && v.w.length > 1 && hasKanji(v.w) &&
      v.w.replace(/\s+/g, "") !== v.r.replace(/\s+/g, ""));
  }
  function wordKanjiEntries(w) {
    var out = [], seen = {};
    w.split("").forEach(function (ch) {
      if (BY_KANJI[ch] && !isDiamond(ch) && !seen[ch]) { seen[ch] = true; out.push(BY_KANJI[ch]); }
    });
    return out;
  }
  function vocabScore(v, deckSet) {
    var setCount = 0, total = 0;
    v.w.split("").forEach(function (ch) {
      if (hasKanji(ch)) total++;
      if (deckSet[ch]) setCount++;
    });
    return setCount * 10 + total * 2 + (v.w.length > 1 ? 1 : 0);
  }
  /* All vocab containing this kanji, best first. Eligibility is by word
     content, wherever the word happens to be filed in the dataset. */
  function vocabCandidates(entry, deckSet) {
    var filedKeys = {};
    (entry.vocab || []).forEach(function (v) { filedKeys[v.w + "\u0000" + v.r] = true; });
    var list = ALL_VOCAB.filter(function (v) {
      return usableVocab(v) &&
        (v.w.indexOf(entry.kanji) !== -1 || filedKeys[v.w + "\u0000" + v.r]);
    });
    list = shuffle(list);
    list.sort(function (a, b) { return vocabScore(b, deckSet) - vocabScore(a, deckSet); });
    return list;
  }
  function readingDistractors(pool, forbidden) {
    var seen = {}, out = [];
    forbidden.forEach(function (t) { seen[t] = true; });
    shuffle(pool).forEach(function (v) {
      if (out.length >= 3) return;
      if (v.r && !seen[v.r]) { seen[v.r] = true; out.push(v.r); }
    });
    return out;
  }
  function explainHTML(e, vocabItem) {
    var html = "";
    var rs = allReadingTexts(e);
    if (rs.length) html += "<p>" + esc(e.kanji) + " — " + esc(rs.join("、")) + " · " + esc(e.meaning) + "</p>";
    if (vocabItem) {
      html += "<p><strong>" + esc(vocabItem.w) + "</strong>（" + esc(vocabItem.r) + "）— " + esc(vocabItem.g) + "</p>";
      var parts = wordKanjiEntries(vocabItem.w).map(function (c) {
        return esc(c.kanji) + "「" + esc(primaryReading(c)) + "」 " + esc(c.meaning);
      });
      if (parts.length > 1) html += '<p class="muted">' + parts.join(" + ") + "</p>";
      html += sentenceHTML(vocabItem);
    }
    return html;
  }
  function buildQuestions(entries) {
    var deckSet = {};
    entries.forEach(function (e) { deckSet[e.kanji] = true; });
    /* Set pool: every usable vocab containing at least one kanji from this
       deck, plus every usable vocab filed under this deck's entries. */
    var deckFiledKeys = {};
    entries.forEach(function (e) {
      (e.vocab || []).forEach(function (v) { deckFiledKeys[v.w + "\u0000" + v.r] = true; });
    });
    var pool = ALL_VOCAB.filter(function (v) {
      return usableVocab(v) &&
        (deckFiledKeys[v.w + "\u0000" + v.r] ||
         v.w.split("").some(function (ch) { return deckSet[ch]; }));
    });
    /* One question per word: a word filed with two readings would otherwise
       appear twice with a different "correct" answer each time. */
    var seenW = {};
    pool = pool.filter(function (v) {
      if (seenW[v.w]) return false;
      seenW[v.w] = true;
      return true;
    });
    /* One question per kotoba in the pool: the prompt is the word itself and
       the answer is the word's own reading, so the reading is always the one
       that fits the context (not a go-on/kun default for a lone kanji). */
    var questions = pool.map(function (v) {
      var anchor = null;
      entries.forEach(function (e) {
        if (!anchor && v.w.indexOf(e.kanji) !== -1) anchor = e;
      });
      var comps = wordKanjiEntries(v.w);
      if (!anchor) anchor = comps[0] || entries[0];
      var ds = readingDistractors(pool, [v.r]);
      if (ds.length < 3) ds = ds.concat(readingDistractors(ALL_VOCAB, [v.r].concat(ds))).slice(0, 3);
      var targets = [anchor.n];
      comps.forEach(function (c) {
        if (targets.indexOf(c.n) === -1) targets.push(c.n);
      });
      return { entry: anchor, type: "kotoba", vocab: v, targets: targets,
        prompt: v.w, promptSub: "kotoba · #" + anchor.n + " " + anchor.kanji,
        kind: "Choose the reading", correct: v.r, choices: shuffle([v.r].concat(ds)) };
    });
    /* Fallback: a deck kanji that never appears inside any pool word still
       gets one single-kanji question, so every set kanji is tested. */
    entries.forEach(function (e) {
      var covered = pool.some(function (v) { return v.w.indexOf(e.kanji) !== -1; });
      if (covered) return;
      var correct = primaryReading(e);
      var sds = fillDistractors(entries, e, primaryReading, allReadingTexts(e).concat([correct]));
      var candidates = vocabCandidates(e, deckSet);
      questions.push({ entry: e, type: "reading", featured: candidates[0] || null, targets: [e.n],
        prompt: e.kanji, promptSub: "kanji #" + e.n,
        kind: "Choose the reading", correct: correct, choices: shuffle([correct].concat(sds)) });
    });
    return questions;
  }
  function startQuiz() {
    clearQuizTimer();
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
      '<span class="prompt-meaning" hidden></span>' +
      '<span class="prompt-sub">' + esc(q.promptSub) + "</span>";
    var box = $("#quiz-choices");
    box.innerHTML = "";
    q.choices.forEach(function (c, i) {
      var b = document.createElement("button");
      b.className = "choice";
      var num = document.createElement("span");
      num.className = "choice-num";
      num.textContent = String(i + 1);
      b.appendChild(num);
      b.appendChild(document.createTextNode(c));
      b.dataset.correct = c === q.correct ? "true" : "false";
      b.addEventListener("click", function () { answerQuestion(q, b); });
      box.appendChild(b);
    });
    quiz.answered = false;
    quiz.lastRight = null;
    var fb = $("#quiz-feedback");
    fb.hidden = true; fb.innerHTML = "";
    $("#btn-quiz-next").hidden = true;
  }
  var quizTimer = null;
  function clearQuizTimer() {
    if (quizTimer) { clearTimeout(quizTimer); quizTimer = null; }
  }
  function answerQuestion(q, btn) {
    if (quiz.answered) return;
    quiz.answered = true;
    var right = btn.dataset.correct === "true";
    quiz.lastRight = right;
    var buttons = $("#quiz-choices").querySelectorAll(".choice");
    buttons.forEach(function (b) {
      b.disabled = true;
      if (b.dataset.correct === "true") b.classList.add("is-correct");
      else if (b === btn) b.classList.add("is-wrong");
    });
    if (right) {
      quiz.score++;
      q.targets.forEach(markKnown);
      var pm = $("#quiz-prompt .prompt-meaning");
      if (pm) {
        pm.textContent = "— " + (q.vocab ? q.vocab.g : q.entry.meaning);
        pm.hidden = false;
      }
    } else {
      q.targets.forEach(markMissed);
      q.targets.forEach(function (n) {
        if (quiz.missed.indexOf(n) === -1) quiz.missed.push(n);
      });
    }
    var fb = $("#quiz-feedback");
    fb.innerHTML = '<span class="fb-verdict ' + (right ? "ok" : "no") + '">' +
      (right ? "Correct" : "Not quite") + '</span><div class="fb-explain">' +
      explainHTML(q.entry, q.vocab || q.featured) + "</div>";
    fb.hidden = false;
    var next = $("#btn-quiz-next");
    next.textContent = quiz.idx + 1 >= quiz.questions.length ? "See results" : "Next";
    next.hidden = false;
    if (right) {
      var qz = quiz, atIdx = quiz.idx;
      clearQuizTimer();
      quizTimer = setTimeout(function () {
        quizTimer = null;
        if (quiz === qz && quiz.idx === atIdx &&
            !document.getElementById("view-quiz").hidden) {
          quiz.idx++;
          renderQuestion();
        }
      }, 800);
    }
  }
  function finishQuiz() {
    var total = quiz.questions.length;
    if (deck.kind === "set") {
      var st = setState(deck.id);
      if (quiz.score >= (st.quizBest || 0)) {
        st.quizBest = quiz.score;
        st.quizBestTotal = total;
      }
      saveState();
    }
    var missedKanji = quiz.missed.map(function (n) { return BY_N[n].kanji; }).join(" ");
    showResult(deckTitle(deck) + " — quiz",
      '<p class="score">' + quiz.score + " / " + total + "</p>" +
      (deck.kind === "set" ? '<p class="muted">Best: ' + state.sets[deck.id].quizBest + " / " + (state.sets[deck.id].quizBestTotal || total) + "</p>" : "") +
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
  function goHome() { clearQuizTimer(); renderHome(); }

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
    clearQuizTimer();
    quiz.idx++;
    renderQuestion();
  });
  document.addEventListener("keydown", function (e) {
    if (!quiz || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.getElementById("view-quiz").hidden) return;
    if (e.key === "Enter") {
      /* After a wrong answer the feedback stays until Enter (or Next).
         preventDefault stops a focused button from also firing. */
      if (quiz.answered && quiz.lastRight === false) {
        e.preventDefault();
        clearQuizTimer();
        quiz.idx++;
        renderQuestion();
      }
      return;
    }
    if (quiz.answered) return;
    var idx = ["1", "2", "3", "4"].indexOf(e.key);
    if (idx === -1) return;
    var btn = $("#quiz-choices").querySelectorAll(".choice")[idx];
    if (btn && !btn.disabled) answerQuestion(quiz.questions[quiz.idx], btn);
  });
  $("#btn-result-again").addEventListener("click", function () {
    if (!deck) return;
    deck._entries = deckEntries(deck);
    if (lastMode === "quiz") startQuiz(); else startFlashcards();
  });
  $("#btn-result-review").addEventListener("click", function () { openMode({ kind: "review" }); });

  renderHome();
})();
