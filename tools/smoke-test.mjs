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
// Q1 by keyboard: correct key -> feedback -> auto-advance after 800ms.
checkQuestion(0);
pressKey(String($$(".choice").findIndex((c) => c.dataset.correct === "true") + 1));
ok(!$("#quiz-feedback").hidden, "Q1 feedback after key press");
await sleep(950);
ok($("#quiz-progress").textContent.includes("Q 2"), "correct answer auto-advances",
  $("#quiz-progress").textContent);
// Q2 by keyboard: wrong key -> stays put.
checkQuestion(1);
const q2Missed = new Set([...promptMain()].filter((ch) => allKanji.has(ch)));
pressKey(String($$(".choice").findIndex((c) => c.dataset.correct === "false") + 1));
ok(!$("#quiz-feedback").hidden, "Q2 feedback after wrong key");
await sleep(950);
ok($("#quiz-progress").textContent.includes("Q 2"), "wrong answer does not auto-advance",
  $("#quiz-progress").textContent);
click($("#btn-quiz-next"), "Next after wrong answer");
// Q3-Q10 by click (immediate Next cancels the auto-advance timer).
for (let i = 2; i < 10; i++) {
  checkQuestion(i);
  click($(".choice[data-correct='true']"), "correct choice");
  ok(!$("#quiz-feedback").hidden, `Q${i + 1} shows feedback`);
  click($("#btn-quiz-next"), "Next button");
}
ok(visible("view-result"), "quiz ends on the results screen");
ok($("#result-body").textContent.includes("9 / 10"), "score 9 / 10 reported (Q2 keyed wrong)",
  $("#result-body").textContent);

console.log("\nmissed deck: one wrong answer in set 2");
click($("#view-result [data-home]"), "back home after quiz");
openSet(2);
click($("#btn-start-quiz"), "quiz button (set 2)");
const missedPrompt = promptMain();
const expectedMissed = new Set([
  ...q2Missed,
  ...[...missedPrompt].filter((ch) => allKanji.has(ch)),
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
