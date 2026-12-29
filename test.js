/*
 * node test.js            exhaustive invariants + hand-worked personas
 * node test.js --quotes   also fetch the article and check every quote is verbatim
 * node test.js --table    print the outcome of all 72 answer combinations
 */
'use strict';
var P = require('./picker.js');
var assert = require('assert');

var combos = P.allCombos();
var checks = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); }

// 1. Exhaustive: every combination of answers.
ok(combos.length === 72, 'expected 3*3*2*2*2 = 72 combinations, got ' + combos.length);
combos.forEach(function (a) {
  var tag = P.encode(a);
  var r = P.recommend(a);
  ok(r && P.CATEGORIES[r.primary], tag + ': primary is a known category');
  ok(P.CATEGORIES[r.second] && r.second !== r.primary, tag + ': second differs from primary');
  ok(Object.keys(r.scores).every(function (k) { return Number.isInteger(r.scores[k]); }), tag + ': integer scores');
  ok(r.scores[r.primary] >= r.scores[r.second], tag + ': primary scores at least the second');

  // Article: "If a human reads every diff, editor-native is enough."
  if (a.review === 'every' && a.parallel === 'one') ok(r.primary === 'editor', tag + ': watched single run -> editor');
  // Article: "If work must proceed while nobody watches, you need terminal or remote"
  if (a.review === 'none') ok(r.primary !== 'editor', tag + ': unattended work never -> editor');
  // A category recommended against one of its own costs must say so.
  if (r.primary === 'remote' && a.pr === 'loose') ok(r.fit === 'gap' && r.gaps.length > 0, tag + ': remote + skim review flags a gap');
  if (r.primary === 'terminal' && a.shell === 'no') ok(r.fit === 'gap' && r.gaps.length > 0, tag + ': terminal + no shell habit flags a gap');
  if (a.review === 'every' && a.parallel === 'many') ok(r.contradiction && r.fit === 'gap', tag + ': contradiction is surfaced');
  if (r.fit === 'clean') ok(r.gaps.length === 0 && !r.contradiction, tag + ': clean fit has no gaps');

  // Share links survive a round trip.
  ok(P.encode(P.decode('#' + tag)) === tag, tag + ': hash round trip');
});

// 2. Untrusted hash input.
['', '#', 'review=every', 'review=<script>&parallel=one&shell=yes&pr=strict&isolation=yes',
 'review=every&parallel=one&shell=yes&pr=strict&isolation=maybe', '&&&=', null, undefined
].forEach(function (bad) {
  ok(P.decode(bad) === null, 'decode rejects ' + JSON.stringify(bad));
});
ok(P.recommend({ review: 'every' }) === null, 'recommend rejects partial answers');

// 3. Personas. Expected scores were added up by hand from the RULES table.
var personas = [
  { who: 'Solo dev pairing in the IDE',
    a: { review: 'every', parallel: 'one', shell: 'no', pr: 'strict', isolation: 'no' },
    primary: 'editor', second: 'remote', fit: 'clean', scores: { editor: 4, terminal: -4, remote: 2 } },
  { who: 'Platform team running a fleet overnight',
    a: { review: 'none', parallel: 'many', shell: 'yes', pr: 'strict', isolation: 'yes' },
    primary: 'terminal', second: 'remote', fit: 'clean', scores: { editor: -5, terminal: 6, remote: 5 } },
  { who: 'Product team, no terminal habit, strict PRs, wants the backlog burned unattended',
    a: { review: 'none', parallel: 'many', shell: 'no', pr: 'strict', isolation: 'no' },
    primary: 'remote', second: 'terminal', fit: 'clean', scores: { editor: -5, terminal: 0, remote: 6 } },
  { who: 'Small startup, skim reviews, wants unattended runs',
    a: { review: 'none', parallel: 'few', shell: 'yes', pr: 'loose', isolation: 'yes' },
    primary: 'terminal', second: 'remote', fit: 'clean', scores: { editor: -3, terminal: 5, remote: -1 } },
  { who: 'Contradiction: a human on every diff, many runs at once',
    a: { review: 'every', parallel: 'many', shell: 'no', pr: 'loose', isolation: 'yes' },
    primary: 'editor', second: 'terminal', fit: 'gap', scores: { editor: 1, terminal: 0, remote: -1 } },
  { who: 'No clean fit: unattended, no shell habit, skim reviews, no hosting of their own',
    a: { review: 'none', parallel: 'one', shell: 'no', pr: 'loose', isolation: 'no' },
    primary: 'remote', second: 'editor', fit: 'gap', scores: { editor: -2, terminal: -2, remote: 0 } }
];
personas.forEach(function (p) {
  var r = P.recommend(p.a);
  checks++; assert.deepStrictEqual(r.scores, p.scores, p.who + ': scores');
  ok(r.primary === p.primary, p.who + ': primary ' + r.primary + ' != ' + p.primary);
  ok(r.second === p.second, p.who + ': second ' + r.second + ' != ' + p.second);
  ok(r.fit === p.fit, p.who + ': fit ' + r.fit + ' != ' + p.fit);
});

console.log('logic: ' + checks + ' checks passed over ' + combos.length + ' combinations and ' + personas.length + ' personas');

if (process.argv.indexOf('--table') !== -1) {
  var tally = { terminal: 0, editor: 0, remote: 0 }, gapCount = 0;
  console.log('\n| review | parallel | shell | pr | isolation | primary | second | fit | T/E/R |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  combos.forEach(function (a) {
    var r = P.recommend(a);
    tally[r.primary]++; if (r.fit === 'gap') gapCount++;
    console.log('| ' + [a.review, a.parallel, a.shell, a.pr, a.isolation, r.primary, r.second, r.fit,
      r.scores.terminal + '/' + r.scores.editor + '/' + r.scores.remote].join(' | ') + ' |');
  });
  console.log('\nprimary counts: ' + JSON.stringify(tally) + ', with a gap: ' + gapCount + ' of ' + combos.length);
}

// 4. Every quoted sentence must appear word for word in the live article.
if (process.argv.indexOf('--quotes') !== -1) {
  fetch(P.SOURCE, { headers: { 'user-agent': 'Mozilla/5.0 quote-check' } }).then(function (res) {
    if (!res.ok) throw new Error('article fetch failed: HTTP ' + res.status);
    return res.text();
  }).then(function (html) {
    var text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ');
    var quotes = P.allQuotes(), missing = [];
    quotes.forEach(function (q) { if (text.indexOf(q.replace(/\s+/g, ' ')) === -1) missing.push(q); });
    if (missing.length) {
      console.error('NOT verbatim in the article (' + missing.length + ' of ' + quotes.length + '):');
      missing.forEach(function (m) { console.error('  - ' + m); });
      process.exit(1);
    }
    console.log('quotes: all ' + quotes.length + ' quoted sentences found verbatim in ' + P.SOURCE);
  }).catch(function (e) { console.error(e.message); process.exit(1); });
}
