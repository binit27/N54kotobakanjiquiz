# N54 Kotoba Kanji Quiz

Learn the 320 kanji from MLC's *Basic Kanji 320* in book order — with their kotoba (words)
and example sentences — using flashcards and a multiple-choice quiz.

Live site: https://binit27.github.io/N54kotobakanjiquiz/

## How it works

- **Sets of 10 in PDF order.** Kanji 1–320 are split into 32 sets of 10, exactly as in the
  book (no locking — pick any set). Sets 1–12 are N5 (kanji 1–120), sets 13–32 are N4.
- **Flashcards.** Tap a card to flip it: readings, meaning, kotoba words and a sentence.
  Mark **Know** or **Don't know**; don't-knows come back until you know them.
- **Multiple-choice quiz.** A full kotoba session for the set: one question per word that
  uses the set's kanji (about 25 words per set — Set 1 has 69), e.g. 手紙 tegami, from
  手+紙. The answer is the word's own reading, so it is always the reading that fits the
  word. All choices are kana readings — no English options — so you practice reading, not
  just meaning. A set kanji that never appears inside any word still gets one single-kanji
  question. Feedback decomposes compound words into their kanji. Keys `1`–`4` also select
  answers; a correct answer advances automatically (its meaning shown beside the kanji),
a wrong one stays for the explanation
until Enter (or the Next button) moves on.
  Each set screen also lists the extra kanji that appear in that set's words — excluding the
  book's diamond-marked kanji (◆, beyond JLPT N4 preparation).
- **Review missed.** Anything you miss (in either mode) goes into a review deck you can
  drill from the home screen until it sticks.

Progress (best quiz score, finished sets, missed kanji) is saved in your browser's
localStorage only — no account, no server.

## Data source

Kanji, readings, meanings, kotoba and sentences come from *Basic Kanji 320, Meguro
Language Center (MLC)*, in the `data/kanji-data.js` format shared with the
[kanjistudy54](https://github.com/binit27/kanjistudy54) repo. Credit to MLC for the
source material.

Note: 8 kanji in the book (#61, #133, #159, #213, #239, #243, #245, #252) have no kotoba
listed; the app shows "No kotoba in the book for this kanji" for those.

## Run locally

No build step — plain HTML/CSS/JS. Either open `index.html` directly, or serve the folder:

```sh
npx serve .
```

## Tests

```sh
npm install
npm test   # data validation + jsdom smoke test (clicks through flashcards & quiz)
```

- `tools/validate.mjs` — checks the dataset (320 unique kanji, sequential numbering,
  N5/N4 split, readings are kana, every kotoba has reading/meaning/sentence).
- `tools/smoke-test.mjs` — loads the real app in jsdom and clicks through a full
  flashcard set, a full quiz, and the missed-review flow.
