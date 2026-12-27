// Headless smoke test. Loads index.html in jsdom, evaluates the real scripts,
// and drives the app like a learner: flashcards, quiz, missed-review deck.
//
//   node tools/smoke-test.mjs

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { JSDOM } from "jsdom";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(join(root, file), "utf8");

let checks = 0;
function ok(condition, label, detail = "") {
  checks += 1;
  if (!condition) {
    console.error(`  FAIL ${label}${detail ? `\n       ${detail}` : ""}`);
    process.exit(1);
  }
  console.log(`  ok  ${label}`);
}

const dom = new JSDOM(read("index.html"), {
  url: "https://example.test/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const { window } = dom;
window.eval(read("data/kanji-data.js"));
window.eval(read("app.js"));

const doc = window.document;
const $ = (s) => doc.querySelector(s);
const $$ = (s) => [...doc.querySelectorAll(s)];
const DATA = window.KANJI_DATA;
function click(el, label) {
  ok(Boolean(el), label || "element exists to click");
  el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
}
function visible(id) { return !doc.getElementById(id).hidden; }
function openSet(id) {
  click($(`.chip[data-set="${id}"]`), `set ${id} chip exists`);
  ok(visible("view-mode"), `set ${id} opens the mode screen`);
}
function choiceText(c) {
  return [...c.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
}
function promptMain() {
  const el = $("#quiz-prompt");
  return [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
}
function pressKey(k) {
  doc.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("\nhome");
ok($("#sets-n5").children.length === 12, "12 N5 set chips render", `found ${$("#sets-n5").children.length}`);
ok($("#sets-n4").children.length === 20, "20 N4 set chips render", `found ${$("#sets-n4").children.length}`);
ok($("#btn-review").hidden, "review deck hidden before any mistakes");

console.log("\nflashcards: set 1, flip + know all 10");
openSet(1);
ok($("#mode-title").textContent === "Set 1", "mode screen titles the set");
click($("#btn-start-flash"), "flashcards button exists");
ok(visible("view-flash"), "flashcard view shows");
ok($("#flash-kanji").textContent === DATA.entries[0].kanji, "first card is kanji #1 in book order",
  `saw ${$("#flash-kanji").textContent}, want ${DATA.entries[0].kanji}`);
click($("#flash-card"), "flash card exists");
ok(!$("#flash-back").hidden, "tapping flips the card");
ok($("#flash-back").textContent.includes(DATA.entries[0].meaning), "back shows the meaning");
ok(!$("#flash-actions").hidden, "Know / Don't know buttons appear after flip");
for (let i = 0; i < 10; i++) {
  click($("#flash-card"), "card to flip");
  click($("#btn-know"), "Know button");
}
ok(visible("view-result"), "finishing the deck shows results");
ok($("#result-title").textContent.includes("flashcards done"), "results confirm flashcards done",
  $("#result-title").textContent);
click($("#view-result [data-home]"), "back-to-sets button on results");
ok(visible("view-home"), "back home from results");
ok($(`.chip[data-set="1"]`).classList.contains("is-done"), "set 1 chip marked done");

console.log("\nquiz: set 1 — kana choices, keys 1-4, auto-advance");
// Eligibility pool rule: tegami sits in set 9's pool (both component kanji
// are in #81-90) exactly once, wherever the word is filed in the dataset.
{
  const tegami = String.fromCharCode(0x624b, 0x7d19);
  const set9 = new Set(DATA.entries.slice(80, 90).map((e) => e.kanji));
  const seen = new Set();
  let found = 0;
  DATA.entries.forEach((e) => (e.vocab || []).forEach((v) => {
    const key = v.w + "\0" + v.r;
    if (seen.has(key)) return;
    seen.add(key);
    if (v.w === tegami && [...v.w].some((ch) => set9.has(ch))) found++;
  }));
  ok(found === 1, "tegami appears once in set 9 eligible pool", String(found));
}
const set1Kanji = new Set(DATA.entries.slice(0, 10).map((e) => e.kanji));
const allKanji = new Set(DATA.entries.map((e) => e.kanji));
/* Extra vocab kanji filed under set 1: in the 320, beyond the head 10.
   (Outside-320 component kanji are all diamond-marked in the book.) */
const set1ExtraVocabKanji = new Set();
DATA.entries.slice(0, 10).forEach((e) => (e.vocab || []).forEach((v) => {
  [...v.w].forEach((ch) => {
    if (allKanji.has(ch) && !set1Kanji.has(ch)) set1ExtraVocabKanji.add(ch);
  });
}));
const set1FiledWords = new Set(
  DATA.entries.slice(0, 10).flatMap((e) => (e.vocab || []).map((v) => v.w))
);
const allReadings = new Set();
DATA.entries.forEach((e) => {
  (e.kun || []).forEach((r) => allReadings.add(r.t));
  (e.on || []).forEach((r) => allReadings.add(r.t));
  (e.vocab || []).forEach((v) => allReadings.add(v.r));
});
/* Mirror of app.js DIAMOND_KANJI (kanji the book marks beyond N4). */
const DIAMOND = new Set(String.fromCharCode(
  0x8a95, 0x5fd9, 0x5bcc, 0x58eb, 0x7a93, 0x7d66, 0x5f53, 0x6b73, 0x6027, 0x5931,
  0x793c, 0x969b, 0x95a2, 0x5104, 0x6d17, 0x6700, 0x679a, 0x7533, 0x8b70, 0x8449,
  0x6563, 0x6e2f, 0x80fd, 0x914d, 0x71b1, 0x5316, 0x6cd5, 0x6388, 0x7531, 0x7121,
  0x4e73, 0x8c5a, 0x756a, 0x99d0, 0x9707, 0x7f8e, 0x8853, 0x4fe1, 0x53f7, 0x5c04,
  0x5438, 0x9000, 0x5bbf, 0x80b2, 0x4e88, 0x5fa9, 0x5cb8, 0x52d9, 0x75db, 0x5352,
  0x7d1a, 0x4ed8, 0x5ff5, 0x6cca, 0x6fef, 0x5371
).split(""));
/* Replicate the app's quiz pool for set 1: every usable kotoba using a set
   kanji (anywhere in the word, or filed under a set entry), deduped, plus a
   fallback single for any set kanji never inside a pool word. */
const allVocabDedup = (() => {
  const seen = new Set(), out = [];
  DATA.entries.forEach((e) => (e.vocab || []).forEach((v) => {
    const k = v.w + "\u0000" + v.r;
    if (!seen.has(k)) { seen.add(k); out.push(v); }
  }));
  return out;
})();
function usableV(v) {
  return Boolean(v && v.w && v.r && v.w.length > 1 &&
    /[\u3400-\u4DBF\u4E00-\u9FFF]/.test(v.w) &&
    v.w.replace(/\s+/g, "") !== v.r.replace(/\s+/g, ""));
}
const set1Entries = DATA.entries.slice(0, 10);
const set1FiledKeys = new Set(
  set1Entries.flatMap((e) => (e.vocab || []).map((v) => v.w + "\u0000" + v.r))
);
const pool1raw = allVocabDedup.filter((v) =>
  usableV(v) && (set1FiledKeys.has(v.w + "\u0000" + v.r) ||
    [...v.w].some((ch) => set1Kanji.has(ch))));
const pool1 = (() => {
  const seen = new Set(), out = [];
  pool1raw.forEach((v) => { if (!seen.has(v.w)) { seen.add(v.w); out.push(v); } });
  return out;
})();
const fallback1 = set1Entries.filter((e) => !pool1.some((v) => v.w.includes(e.kanji)));
const expectedQ1 = pool1.length + fallback1.length;
/* Kanji marked missed for a wrong answer: the anchor kanji plus every
   in-book (non-diamond) kanji inside the word. */
function targetsFor(prompt, deckEntries) {
  const comps = [...new Set([...prompt].filter((ch) => allKanji.has(ch) && !DIAMOND.has(ch)))];
  let anchor = deckEntries.find((e) => prompt.includes(e.kanji));
  if (!anchor) anchor = comps.length ? DATA.entries.find((e) => e.kanji === comps[0]) : deckEntries[0];
  return new Set([anchor.kanji, ...comps]);
}
const seenVocabPrompts = new Set();
function checkQuestion(i) {
  const right = $(".choice[data-correct='true']");
  ok(Boolean(right), `Q${i + 1} has a correct choice`);
  ok($$(".choice").length === 4, `Q${i + 1} offers 4 choices`, `found ${$$(".choice").length}`);
  $$(".choice").forEach((c) => {
    ok(allReadings.has(choiceText(c)), `Q${i + 1} choice is a kana reading`, choiceText(c));
  });
  const p = promptMain();
  const isSingle = p.length === 1 && set1Kanji.has(p);
  const isVocab = p.length > 1 &&
    (set1FiledWords.has(p) || [...p].some((ch) => set1Kanji.has(ch)));
  ok(isSingle || isVocab, `Q${i + 1} prompt is a set kanji or its vocab`, p);
  if (isVocab) {
    ok(!seenVocabPrompts.has(p), `Q${i + 1} vocab prompt not repeated`, p);
    seenVocabPrompts.add(p);
  }
}
openSet(1);
ok(set1ExtraVocabKanji.size === 7, "set 1 has 7 extra vocab kanji",
  String(set1ExtraVocabKanji.size));
set1ExtraVocabKanji.forEach((ch) => {
  ok($("#mode-vocab").textContent.includes(ch), "mode screen lists a set 1 vocab kanji");
});
click($("#btn-start-quiz"), "quiz button exists");
ok(visible("view-quiz"), "quiz view shows");
ok(fallback1.length === 0, "every set 1 kanji appears in a pool word (no fallback singles)");
ok($("#quiz-progress").textContent.includes(`/ ${expectedQ1}`),
  `quiz length is all its kotoba (${expectedQ1} = pool ${pool1.length} + fallback ${fallback1.length})`,
  $("#quiz-progress").textContent);
// Enter before answering does nothing.
checkQuestion(0);
pressKey("Enter");
ok($("#quiz-feedback").hidden, "Enter before answering does nothing");
ok($("#quiz-progress").textContent.includes("Q 1"), "still on Q1 after Enter",
  $("#quiz-progress").textContent);
// Q1 by keyboard: correct key -> feedback -> auto-advance after 800ms.
pressKey(String($$(".choice").findIndex((c) => c.dataset.correct === "true") + 1));
ok(!$("#quiz-feedback").hidden, "Q1 feedback after key press");
const pm1 = $("#quiz-prompt .prompt-meaning");
ok(Boolean(pm1) && !pm1.hidden && pm1.textContent.trim().startsWith("—"),
  "meaning shown beside the kanji after a correct answer", pm1 && pm1.textContent);
await sleep(950);
ok($("#quiz-progress").textContent.includes("Q 2"), "correct answer auto-advances",
  $("#quiz-progress").textContent);
// Q2 by keyboard: wrong key -> stays put.
checkQuestion(1);
const q2Missed = targetsFor(promptMain(), set1Entries);
pressKey(String($$(".choice").findIndex((c) => c.dataset.correct === "false") + 1));
ok(!$("#quiz-feedback").hidden, "Q2 feedback after wrong key");
ok($("#quiz-prompt .prompt-meaning").hidden, "meaning stays hidden after a wrong answer");
await sleep(950);
ok($("#quiz-progress").textContent.includes("Q 2"), "wrong answer does not auto-advance",
  $("#quiz-progress").textContent);
// Enter moves on after a wrong answer.
pressKey("Enter");
ok($("#quiz-progress").textContent.includes("Q 3"), "Enter advances after a wrong answer",
  $("#quiz-progress").textContent);
ok($("#quiz-feedback").hidden, "feedback cleared on the next question");
// Q3 onwards by click (immediate Next cancels the auto-advance timer).
// Correct answers mark their kanji known, which can clear Q2's miss.
const clearedBy = new Set();
for (let i = 2; i < expectedQ1; i++) {
  checkQuestion(i);
  targetsFor(promptMain(), set1Entries).forEach((ch) => clearedBy.add(ch));
  click($(".choice[data-correct='true']"), "correct choice");
  ok(!$("#quiz-feedback").hidden, `Q${i + 1} shows feedback`);
  click($("#btn-quiz-next"), "Next button");
}
ok(visible("view-result"), "quiz ends on the results screen");
ok($("#result-body").textContent.includes(`${expectedQ1 - 1} / ${expectedQ1}`),
  `score ${expectedQ1 - 1} / ${expectedQ1} reported (Q2 keyed wrong)`,
  $("#result-body").textContent);

console.log("\nmissed deck: one wrong answer in set 2");
click($("#view-result [data-home]"), "back home after quiz");
openSet(2);
click($("#btn-start-quiz"), "quiz button (set 2)");
const missedPrompt = promptMain();
const expectedMissed = new Set([
  ...[...q2Missed].filter((ch) => !clearedBy.has(ch)),
  ...targetsFor(missedPrompt, DATA.entries.slice(10, 20)),
]).size;
const wrong = $(".choice[data-correct='false']");
ok(Boolean(wrong), "a wrong choice exists to click");
click(wrong, "wrong choice");
ok(!$("#quiz-feedback").hidden, "feedback shows after a wrong answer");
click($("#view-quiz [data-home]"), "back to sets mid-quiz");
ok(visible("view-home"), "home after leaving quiz");
ok(!$("#btn-review").hidden, "review deck appears after a mistake");
ok($("#review-count").textContent.includes(`${expectedMissed} kanji`),
  `review count ${expectedMissed} (set 1 Q2 + set 2 missed kanji)`,
  $("#review-count").textContent);

console.log("\nreview deck: clear the missed kanji");
click($("#btn-review"), "review deck button");
ok($("#mode-title").textContent === "Review missed", "mode screen titles the review deck");
click($("#btn-start-flash"), "review flashcards button");
for (let i = 0; i < expectedMissed; i++) {
  click($("#flash-card"), "review card flip");
  click($("#btn-know"), "review Know button");
}
ok(visible("view-result"), "review finishes when all missed kanji are known");
click($("#view-result [data-home]"), "back home after review");
ok($("#btn-review").hidden, "review deck clears once the kanji is known");

console.log(`\n${checks} checks passed\n`);
