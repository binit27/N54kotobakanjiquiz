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

console.log("\nquiz: set 1, answer all 10 correctly");
openSet(1);
click($("#btn-start-quiz"), "quiz button exists");
ok(visible("view-quiz"), "quiz view shows");
for (let i = 0; i < 10; i++) {
  const right = $(".choice[data-correct='true']");
  ok(Boolean(right), `Q${i + 1} has a correct choice`);
  ok($$(".choice").length === 4, `Q${i + 1} offers 4 choices`, `found ${$$(".choice").length}`);
  click(right, "correct choice");
  ok(!$("#quiz-feedback").hidden, `Q${i + 1} shows feedback`);
  click($("#btn-quiz-next"), "Next button");
}
ok(visible("view-result"), "quiz ends on the results screen");
ok($("#result-body").textContent.includes("10 / 10"), "perfect score reported",
  $("#result-body").textContent);

console.log("\nmissed deck: one wrong answer in set 2");
click($("#view-result [data-home]"), "back home after quiz");
openSet(2);
click($("#btn-start-quiz"), "quiz button (set 2)");
const wrong = $(".choice[data-correct='false']");
ok(Boolean(wrong), "a wrong choice exists to click");
click(wrong, "wrong choice");
ok(!$("#quiz-feedback").hidden, "feedback shows after a wrong answer");
click($("#view-quiz [data-home]"), "back to sets mid-quiz");
ok(visible("view-home"), "home after leaving quiz");
ok(!$("#btn-review").hidden, "review deck appears after a mistake");
ok($("#review-count").textContent.includes("1 kanji"), "review count is 1",
  $("#review-count").textContent);

console.log("\nreview deck: clear the missed kanji");
click($("#btn-review"), "review deck button");
ok($("#mode-title").textContent === "Review missed", "mode screen titles the review deck");
click($("#btn-start-flash"), "review flashcards button");
click($("#flash-card"), "review card flip");
click($("#btn-know"), "review Know button");
ok(visible("view-result"), "single-card review finishes");
click($("#view-result [data-home]"), "back home after review");
ok($("#btn-review").hidden, "review deck clears once the kanji is known");

console.log(`\n${checks} checks passed\n`);
