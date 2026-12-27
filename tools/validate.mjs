// Validates data/kanji-data.js against what the app assumes.
//   node tools/validate.mjs
// Exits non-zero on the first failed assertion. Known source gaps
// (kanji with no kotoba in the MLC book) are warnings, not failures.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = readFileSync(join(root, "data/kanji-data.js"), "utf8");
const json = raw.slice(raw.indexOf("=") + 1, raw.lastIndexOf(";"));
const DATA = JSON.parse(json);

let checks = 0;
function ok(cond, label, detail = "") {
  checks += 1;
  if (!cond) {
    console.error(`  FAIL ${label}${detail ? `\n       ${detail}` : ""}`);
    process.exit(1);
  }
  console.log(`  ok  ${label}`);
}
function warn(label, detail = "") {
  console.log(`  warn ${label}${detail ? ` (${detail})` : ""}`);
}

const entries = DATA.entries;
// Kana, allowing book annotations like "なに+[noun] なん+[counter]" (#49 何).
const isKana = (t) => {
  const stripped = t.replace(/\[[^\]]*\]/g, "").replace(/[\s+・（）ー/0-9～]/g, "");
  return stripped.length > 0 && /^[\u3040-\u30ff\u31f0-\u31ff]+$/u.test(stripped);
};

console.log("\nmeta");
ok(DATA.meta && DATA.meta.total === 320, "meta.total is 320");
ok(DATA.meta.source.includes("Meguro Language Center"), "meta.source credits MLC");

console.log("\nentries");
ok(Array.isArray(entries) && entries.length === 320, "exactly 320 entries", `found ${entries?.length}`);
ok(entries.every((e, i) => e.n === i + 1), "numbered 1..320 in book order, no gaps");
ok(new Set(entries.map((e) => e.kanji)).size === 320, "all kanji unique");
ok(entries.every((e) => [...e.kanji].length === 1), "every kanji is a single character");
ok(entries.every((e) => e.level === (e.n <= 120 ? "N5" : "N4")), "level matches book order (1-120 N5, 121-320 N4)");
ok(entries.every((e) => typeof e.meaning === "string" && e.meaning.trim().length > 0), "every entry has a meaning");

console.log("\nreadings");
ok(
  entries.every((e) => [...(e.kun || []), ...(e.on || [])].length > 0),
  "every entry has at least one reading",
);
ok(
  entries.every((e) =>
    [...(e.kun || []), ...(e.on || [])].every((r) => typeof r.t === "string" && isKana(r.t))),
  "all readings are kana only (book annotations in [brackets] allowed)",
  entries.flatMap((e) =>
    [...(e.kun || []), ...(e.on || [])]
      .filter((r) => !isKana(r.t))
      .map((r) => `#${e.n}:${r.t}`)).slice(0, 5).join(" "),
);

console.log("\nkotoba");
let vocabCount = 0;
const noVocab = [];
for (const e of entries) {
  if (!e.vocab || e.vocab.length === 0) { noVocab.push(e.n); continue; }
  vocabCount += e.vocab.length;
  ok(
    e.vocab.every((v) => v.w && v.r && v.g),
    `#${e.n} ${e.kanji}: kotoba have word, reading and gloss`,
    JSON.stringify(e.vocab.find((v) => !(v.w && v.r && v.g))),
  );
  ok(
    e.vocab.every((v) => isKana(v.r)),
    `#${e.n} ${e.kanji}: kotoba readings are kana only`,
    e.vocab.filter((v) => !isKana(v.r)).map((v) => v.r).slice(0, 3).join(" "),
  );
  ok(
    e.vocab.every((v) => v.sentences?.length >= 1 && v.sentences[0].jp && v.sentences[0].en),
    `#${e.n} ${e.kanji}: every kotoba has an example sentence`,
  );
}
console.log(`  ok  ${vocabCount} kotoba items across ${320 - noVocab.length} kanji`);
if (noVocab.length) warn(`${noVocab.length} kanji have no kotoba in the source`, `#${noVocab.join(", #")}`);

console.log(`\n${checks} checks passed\n`);
