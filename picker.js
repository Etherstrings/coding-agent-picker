/*
 * Coding-agent category picker: decision logic, no DOM.
 *
 * The framework and every quoted sentence come from the CTAIO article
 * "Stop comparing AI coding agents by model quality" (11 Aug 2026):
 * https://ctaio.dev/en/agentic-ai/ai-coding-agents/
 *
 * The weights are this tool's interpretation of that article. They live in
 * one table (RULES) so a reader can disagree with a number and change it.
 * Rules with quote === null are interpretation and are labelled so in the UI.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Picker = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SOURCE = 'https://ctaio.dev/en/agentic-ai/ai-coding-agents/';

  var CATEGORIES = {
    terminal: {
      name: 'Terminal-native',
      what: 'The agent runs as a process in your shell with access to the same tools you have.',
      strength: 'This category gives the most control and by far the best supervision surface',
      cost: 'it is the least friendly to people who do not live in a terminal, and the isolation is whatever you set up yourself.',
      firstAxis: 'isolation'
    },
    editor: {
      name: 'Editor-native',
      what: 'The agent lives inside the IDE and shares its context: open files, cursor, project index, diagnostics.',
      strength: 'The feedback loop is the tightest of the three and the diff review is the most comfortable',
      cost: 'you are in the loop by design, so this category does not scale past your own attention.',
      firstAxis: 'permission'
    },
    remote: {
      name: 'Remote and asynchronous',
      what: 'You hand over a task, the agent works in a hosted environment, and you get a pull request.',
      strength: 'This is the only category that scales beyond what one person can watch',
      cost: 'it demands the most disciplined review, and it is where confidently-wrong output does the most damage',
      firstAxis: 'observability'
    }
  };

  // The article's first step is "Pick the category from your review capacity",
  // so review capacity is question one and carries the largest weights.
  var QUESTIONS = [
    { key: 'review', label: 'Who looks at a change while the agent is making it?', options: [
      ['every', 'A human reads every diff as it is produced'],
      ['some', 'Someone checks in some of the time'],
      ['none', 'Work has to proceed while nobody watches']
    ] },
    { key: 'parallel', label: 'How many agent runs do you want going at once?', options: [
      ['one', 'One, next to me'],
      ['few', 'Two or three'],
      ['many', 'More than a couple']
    ] },
    { key: 'shell', label: 'Does the team live in a terminal?', options: [
      ['yes', 'Yes'],
      ['no', 'No, mostly in the IDE or the browser']
    ] },
    { key: 'pr', label: 'What does pull-request review look like today?', options: [
      ['strict', 'Every PR gets a real read, and tests have to pass'],
      ['loose', 'Often a skim before merge']
    ] },
    { key: 'isolation', label: 'Can you set up throwaway checkouts or containers yourselves?', options: [
      ['yes', 'Yes'],
      ['no', 'No, someone else would have to host that']
    ] }
  ];

  var RULES = [
    { id: 'review-every', when: ['review', 'every'], pts: { editor: 3 },
      quote: 'If a human reads every diff, editor-native is enough.' },
    { id: 'review-none', when: ['review', 'none'], pts: { terminal: 2, remote: 2, editor: -3 },
      quote: 'If work must proceed while nobody watches, you need terminal or remote and you need the supervision to go with it.' },
    { id: 'review-some', when: ['review', 'some'], pts: { terminal: 1, editor: 1 }, quote: null,
      note: 'The article names only the two ends. Part-time watching keeps both editor and terminal workable.' },

    { id: 'parallel-many-remote', when: ['parallel', 'many'], pts: { remote: 2 },
      quote: 'This is the only category that scales beyond what one person can watch' },
    { id: 'parallel-many-terminal', when: ['parallel', 'many'], pts: { terminal: 2 },
      quote: 'It is also the only category where you can wrap the agent in your own process management, which matters the moment you run more than a couple at once.' },
    { id: 'parallel-many-editor', when: ['parallel', 'many'], pts: { editor: -2 },
      quote: 'you are in the loop by design, so this category does not scale past your own attention.' },
    { id: 'parallel-few', when: ['parallel', 'few'], pts: { terminal: 1 }, quote: null,
      note: 'Two or three runs is where your own process management starts to pay for itself.' },
    { id: 'parallel-one', when: ['parallel', 'one'], pts: { editor: 1 },
      quote: 'The feedback loop is the tightest of the three and the diff review is the most comfortable' },

    { id: 'shell-no', when: ['shell', 'no'], pts: { terminal: -3 },
      quote: 'it is the least friendly to people who do not live in a terminal' },
    { id: 'shell-yes', when: ['shell', 'yes'], pts: { terminal: 1 },
      quote: 'This category gives the most control and by far the best supervision surface' },

    { id: 'pr-loose', when: ['pr', 'loose'], pts: { remote: -3 },
      quote: 'it demands the most disciplined review, and it is where confidently-wrong output does the most damage' },
    { id: 'pr-strict', when: ['pr', 'strict'], pts: { remote: 1 },
      quote: 'it demands the most disciplined review' },

    { id: 'isolation-no', when: ['isolation', 'no'], pts: { terminal: -1, remote: 1 },
      quote: 'the isolation is whatever you set up yourself' },
    { id: 'isolation-yes', when: ['isolation', 'yes'], pts: { terminal: 1 },
      quote: 'the isolation is whatever you set up yourself' }
  ];

  // Equal scores go to the category that asks least of the team to run.
  var TIE_BREAK = ['editor', 'terminal', 'remote'];

  var CONTRADICTION = {
    text: 'You asked for a human on every diff and for more than a couple of runs at once. One reader cannot do both.',
    quote: 'you are in the loop by design, so this category does not scale past your own attention.'
  };

  // Observability first and extensibility last are the article's own weighting.
  // The middle three keep the order the article lists them in.
  var AXES = [
    { key: 'observability', name: 'Observability', ask: 'When it fails, what can you see?',
      detail: 'Whether there is a transcript, whether the tool calls are logged, whether you can tell why it decided something.',
      weight: 'it is the one we would now weight highest' },
    { key: 'permission', name: 'Permission model', ask: 'What will it do without asking?',
      detail: 'The useful question is not whether a tool has an approval prompt but whether the prompt is granular enough to leave on.' },
    { key: 'context', name: 'Context strategy', ask: 'Every agent hits the window.',
      detail: 'What it does then is a real product decision: silently truncate, compact and continue, or start fresh.' },
    { key: 'isolation', name: 'Isolation', ask: 'Can it run in a throwaway checkout or container?',
      detail: 'This is the difference between a bad run costing you a revert and costing you an afternoon.' },
    { key: 'extensibility', name: 'Extensibility',
      ask: 'Whether the agent can reach your systems: databases, ticketing, browsers, internal APIs.',
      detail: '', weight: 'a reason to weight it lower than vendors would like' }
  ];

  var NEXT_STEPS = [
    { head: 'Test on your worst codebase, not your best.',
      detail: 'Every agent looks capable on a clean, well-tested repository.' },
    { head: 'Measure review time, not generation time.',
      detail: 'The metric that predicts whether this works for a team is how long a change takes to become mergeable, including the arguing.' },
    { head: 'Run two.',
      detail: 'having a second tool available costs little compared with being wrong about the first' }
  ];

  function isValid(answers) {
    if (!answers || typeof answers !== 'object') return false;
    return QUESTIONS.every(function (q) {
      return q.options.some(function (o) { return o[0] === answers[q.key]; });
    });
  }

  function recommend(answers) {
    if (!isValid(answers)) return null;
    var scores = { terminal: 0, editor: 0, remote: 0 };
    var fired = RULES.filter(function (r) { return answers[r.when[0]] === r.when[1]; });
    fired.forEach(function (r) {
      Object.keys(r.pts).forEach(function (c) { scores[c] += r.pts[c]; });
    });
    var ranked = TIE_BREAK.slice().sort(function (a, b) {
      return (scores[b] - scores[a]) || (TIE_BREAK.indexOf(a) - TIE_BREAK.indexOf(b));
    });
    var primary = ranked[0];
    var gaps = fired.filter(function (r) { return (r.pts[primary] || 0) < 0; });
    var contradiction = (answers.review === 'every' && answers.parallel === 'many') ? CONTRADICTION : null;
    return {
      primary: primary,
      second: ranked[1],
      ranked: ranked,
      scores: scores,
      fired: fired,
      gaps: gaps,
      contradiction: contradiction,
      fit: (gaps.length || contradiction) ? 'gap' : 'clean'
    };
  }

  function encode(answers) {
    return QUESTIONS.map(function (q) { return q.key + '=' + answers[q.key]; }).join('&');
  }

  // The hash is untrusted input: anything outside the known options is dropped.
  function decode(str) {
    var raw = {};
    String(str == null ? '' : str).replace(/^#/, '').split('&').forEach(function (pair) {
      var i = pair.indexOf('=');
      if (i > 0) raw[pair.slice(0, i)] = pair.slice(i + 1);
    });
    var clean = {};
    QUESTIONS.forEach(function (q) { clean[q.key] = raw[q.key]; });
    return isValid(clean) ? clean : null;
  }

  function allCombos() {
    var out = [{}];
    QUESTIONS.forEach(function (q) {
      var next = [];
      out.forEach(function (partial) {
        q.options.forEach(function (o) {
          var copy = {};
          Object.keys(partial).forEach(function (k) { copy[k] = partial[k]; });
          copy[q.key] = o[0];
          next.push(copy);
        });
      });
      out = next;
    });
    return out;
  }

  function allQuotes() {
    var qs = [CONTRADICTION.quote];
    Object.keys(CATEGORIES).forEach(function (k) {
      qs.push(CATEGORIES[k].what, CATEGORIES[k].strength, CATEGORIES[k].cost);
    });
    RULES.forEach(function (r) { if (r.quote) qs.push(r.quote); });
    AXES.forEach(function (a) { qs.push(a.ask); if (a.detail) qs.push(a.detail); if (a.weight) qs.push(a.weight); });
    NEXT_STEPS.forEach(function (s) { qs.push(s.head, s.detail); });
    return qs.filter(function (q, i) { return qs.indexOf(q) === i; });
  }

  return {
    SOURCE: SOURCE, CATEGORIES: CATEGORIES, QUESTIONS: QUESTIONS, RULES: RULES,
    TIE_BREAK: TIE_BREAK, AXES: AXES, NEXT_STEPS: NEXT_STEPS,
    isValid: isValid, recommend: recommend, encode: encode, decode: decode,
    allCombos: allCombos, allQuotes: allQuotes
  };
});
