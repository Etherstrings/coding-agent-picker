# Coding-agent category picker

Unofficial prototype for [ctaio.dev](https://ctaio.dev/).
Live: https://etherstrings.github.io/coding-agent-picker/

## What it is

Five questions about how a team reviews work. The answer is a **category** of AI coding
agent (terminal-native, editor-native, or remote and asynchronous), the reasons, the cost
you accept, a second tool, and the questions to ask any vendor in that category.

It is built on the framework in CTAIO's article
[Stop comparing AI coding agents by model quality](https://ctaio.dev/en/agentic-ai/ai-coding-agents/).
That article gives a sequence for choosing, but it is prose only. This turns the sequence
into something a reader can answer in a minute and send to a colleague.

## Decisions

- **Category, not product.** The article says it has "no feature grid and no ranking"
  because ranked lists go stale. The picker keeps that position.
- **Review capacity is question one** and carries the largest weights, because the
  article's first step is "Pick the category from your review capacity."
- **Every rule cites its sentence.** Rules with no sentence behind them are tagged
  "interpretation" in the UI. The weights are mine and sit in one table in `picker.js`.
- **It says when nothing fits.** If the winning category conflicts with one of your
  answers, the result is marked "fits, with a gap to close first" and names the gap.
  22 of the 72 answer combinations end that way.
- **Logic has no DOM.** `picker.js` is a pure function, so Node can test every combination.
- **One static page, one script.** No build, no dependencies, no network requests after
  load, no tracking. Answers live in the URL hash, which makes a result shareable.
- **`noindex`.** The page quotes the article heavily; it should not compete with it in search.
- **Hash input is untrusted.** Unknown values are dropped, and the page writes with
  `textContent` only.

## How it was checked

```
node test.js --quotes --table
```

- All 72 answer combinations run against invariants taken from the article
  (for example: unattended work never returns editor-native).
- Six personas whose scores were added up by hand before running.
- Every quoted sentence (32) is fetched from the live article and matched word for word.
- Share links round-trip; malformed hashes are rejected.

## Limits

- The weights are a judgement call and have not been tested with readers.
- The article gives two ends of "who watches"; the middle option is interpretation.
- No product names, by design, so it will not tell you what to buy.
