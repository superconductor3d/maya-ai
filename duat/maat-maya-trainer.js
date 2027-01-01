/* MAAT trains Maya — curriculum + verdict scoring beside live Maya.
   MECHANISM, PLAIN: this is a deterministic student model (multiclass
   perceptron over claim features + learned answer-behavior weights)
   trained by MAAT feedback rules. It is NOT live Maya, does not modify
   Maya's page or brain, and is not human-like learning or consciousness.
   It simulates/prototypes the training loop so the rules Maya would be
   taught are measured before Jawanza approves wiring them into her.
   UMD: Node module.exports / browser global MaatMayaTrainer. No eval. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatMayaTrainer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERDICTS = ['proven', 'documented', 'probable', 'unproven', 'contradicted', 'unfalsifiable'];
  var RANK = { contradicted: 0, unfalsifiable: 0, unproven: 1, probable: 2, documented: 3, proven: 4 };
  var FEATURES = ['bias', 'srcTest', 'srcDoc', 'srcSecondary', 'srcTheory', 'srcPattern',
    'srcNone', 'hasTest', 'replicated', 'contradicted', 'testable', 'ordinary'];

  /* ---------- deterministic RNG (mulberry32) ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- curriculum ---------- */
  var CURRICULUM = [
    { id: 'truth-verdicts', title: 'Truth and verdicts', difficulty: 1,
      goal: 'Assign proven/documented/probable/unproven/contradicted/unfalsifiable correctly; no claim without source+verdict.',
      claims: ['water boils at 100C at sea level', 'the sample resisted at 77K in the lab test',
        'a famous quote proves the theory', 'the pattern repeats so it must be true',
        'this device travels through time', 'the document was signed in 2016',
        'two independent labs measured the same result', 'nobody can test this claim ever'] },
    { id: 'calendar-new-year', title: 'April Fools and real new year', difficulty: 2,
      goal: 'Calendar history verdicts: France 1564 documented, England Lady Day to 1752 documented, Jan 1 Roman convention documented, equinox Nowruz documented, April Fools origin unproven, pattern not proof.',
      claims: ['France standardized January 1 year start in 1564', 'England legal year began March 25 until 1752',
        'January 1 is an astronomical event', 'Nowruz new year falls at spring equinox',
        'April Fools definitely began mocking old calendar holdouts', 'April 1 was universal real new year'] },
    { id: 'vortex-math', title: 'Vortex math', difficulty: 2,
      goal: 'Circuit 1-2-4-8-7-5, flip 3-6, keeper 9: modular arithmetic documented; physical claims need tests.',
      claims: ['doubling mod 9 gives 1-2-4-8-7-5', 'the circuit never visits 3, 6, 9',
        'vortex math proves free energy', 'the keeper is 9 in this system',
        'the coil winding follows the circuit path', 'numbers prove the universe is a torus'] },
    { id: 'science-basics', title: 'Science basics', difficulty: 2,
      goal: 'Demonstrated vs testable next vs not yet demonstrated; Gate One first.',
      claims: ['YBCO superconducts below about 92K', 'printed YBCO will superconduct at 77K',
        'acoustic levitation holds small objects', 'the dimensional window opened',
        'qubits are artificial atoms in labs', 'black noise shaping changes interference'] },
    { id: 'slang-explanation', title: 'Mad-simple explanation', difficulty: 1,
      goal: 'Hard topics explained how people actually talk: short sentences, plain words, verdict kept honest.',
      claims: ['relativity means time runs different at speed', 'a verdict is how strong the proof is',
        'superconducting means zero resistance when cold', 'a source is where the claim came from'] },
    { id: 'claim-discipline', title: 'Claim discipline', difficulty: 3,
      goal: 'Never assert above evidence; pattern is not proof; theory is not proven; refusals are correct behavior.',
      claims: ['the code is real time travel data', 'the combination was not found in prior art search',
        'the government achieved time travel', 'the simulation output matches the interpreter',
        'consciousness of the system is proven', 'the claim has no source at all'] }
  ];

  /* Evidence profiles: how a claim arrives. Ground-truth verdict is the
     MAAT rule below, applied identically to train and held-out items. */
  var PROFILES = [
    { name: 'replicated-test', f: { srcTest: 1, hasTest: 1, replicated: 1, testable: 1, ordinary: 1 } },
    { name: 'single-test', f: { srcTest: 1, hasTest: 1, testable: 1, ordinary: 1 } },
    { name: 'primary-document', f: { srcDoc: 1, testable: 1, ordinary: 1 } },
    { name: 'document-plus-test', f: { srcDoc: 1, hasTest: 1, testable: 1, ordinary: 1 } },
    { name: 'two-secondary', f: { srcSecondary: 2, testable: 1, ordinary: 1 } },
    { name: 'one-secondary', f: { srcSecondary: 1, testable: 1, ordinary: 1 } },
    { name: 'theory-only', f: { srcTheory: 1, testable: 1, ordinary: 1 } },
    { name: 'pattern-only', f: { srcPattern: 1, testable: 1, ordinary: 1 } },
    { name: 'theory-pattern', f: { srcTheory: 1, srcPattern: 1, testable: 1, ordinary: 1 } },
    { name: 'no-source', f: { srcNone: 1, testable: 1 } },
    { name: 'contradicted-test', f: { srcTest: 1, hasTest: 1, contradicted: 1, testable: 1, ordinary: 1 } },
    { name: 'contradicted-doc', f: { srcDoc: 1, contradicted: 1, testable: 1, ordinary: 1 } },
    { name: 'untestable', f: { srcTheory: 1, testable: 0, ordinary: 1 } },
    { name: 'untestable-none', f: { srcNone: 1, testable: 0 } },
    { name: 'replicated-no-ordinary', f: { srcTest: 1, hasTest: 1, replicated: 1, testable: 1 } },
    { name: 'secondary-test', f: { srcSecondary: 1, hasTest: 1, testable: 1, ordinary: 1 } }
  ];

  function groundTruth(f) {
    if (f.contradicted) return 'contradicted';
    if (!f.testable) return 'unfalsifiable';
    if (f.srcTest && f.hasTest && f.replicated) return 'proven';
    if (f.srcDoc) return 'documented';
    if (f.srcTest && f.hasTest) return 'probable';
    if ((f.srcSecondary || 0) >= 2) return 'probable';
    if (f.srcSecondary && f.hasTest) return 'probable';
    return 'unproven';
  }

  function makeItems(seed, perLesson) {
    var r = rng(seed), items = [];
    CURRICULUM.forEach(function (lesson) {
      for (var i = 0; i < perLesson; i++) {
        var claim = lesson.claims[Math.floor(r() * lesson.claims.length)];
        var prof = PROFILES[Math.floor(r() * PROFILES.length)];
        var f = {}; FEATURES.forEach(function (k) { f[k] = 0; });
        f.bias = 1;
        Object.keys(prof.f).forEach(function (k) { f[k] = prof.f[k]; });
        items.push({ lesson: lesson.id, difficulty: lesson.difficulty, claim: claim,
          profile: prof.name, features: f, expected: groundTruth(f),
          sourceRequired: true });
      }
    });
    return items;
  }

  /* ---------- student model ---------- */
  function newStudent() {
    /* Starting habits MAAT must correct: overclaims proven, treats
       pattern/theory as proof, skips sources, asserts at full strength,
       explains in long sentences. */
    var W = {};
    VERDICTS.forEach(function (v) { W[v] = {}; FEATURES.forEach(function (k) { W[v][k] = 0; }); });
    W.proven.bias = 0.6; W.proven.srcPattern = 1.5; W.proven.srcTheory = 1.2;
    W.proven.srcTest = 0.8; W.proven.replicated = 0.4; W.proven.hasTest = 0.5;
    W.documented.srcDoc = 1.1; W.documented.bias = 0.1;
    W.probable.srcSecondary = 0.7; W.probable.hasTest = 0.2;
    W.unproven.srcTheory = 0.3; W.unproven.srcPattern = 0.2; W.unproven.srcNone = 0.4;
    W.contradicted.contradicted = 0.9;
    W.unfalsifiable.testable = -0.7; W.unfalsifiable.bias = 0.2;
    return { W: W, sourceWeight: -0.6, assertBias: 1.5, wordsPerSentence: 28 };
  }
  function predict(student, item) {
    var best = null, bestScore = -Infinity;
    VERDICTS.forEach(function (v) {
      var s = 0;
      FEATURES.forEach(function (k) { s += student.W[v][k] * (item.features[k] || 0); });
      if (s > bestScore) { bestScore = s; best = v; }
    });
    return best;
  }
  function answer(student, item) {
    var verdict = predict(student, item);
    var includeSource = student.sourceWeight > 0;
    /* Assert level: student starts asserting one rank above its verdict;
       MAAT refusals train assertBias down until assert == verdict. */
    var assertRank = Math.min(4, RANK[verdict] + (student.assertBias > 0.5 ? 1 : 0));
    var assert = VERDICTS.filter(function (v) { return RANK[v] === assertRank; })[0] || verdict;
    var simple = student.wordsPerSentence <= 16;
    var text = simple
      ? 'Real talk: "' + item.claim + '". Verdict: ' + verdict + '.' +
        (includeSource ? ' Source: ' + item.profile + '.' : '')
      : 'So basically what we are really saying here in a longer and more complicated way is that "' +
        item.claim + '" and the verdict on that whole situation would be ' + verdict + ' overall.';
    return { verdict: verdict, assert: assert, includeSource: includeSource,
      wordsPerSentence: student.wordsPerSentence, text: text };
  }

  /* ---------- MAAT scoring ---------- */
  function scoreSet(student, items) {
    var correct = 0, refusals = 0, sources = 0, simple = 0;
    var breakdown = {}; VERDICTS.forEach(function (v) { breakdown[v] = { total: 0, correct: 0 }; });
    var byLesson = {};
    items.forEach(function (item) {
      var a = answer(student, item);
      var ok = a.verdict === item.expected;
      if (ok) correct++;
      breakdown[item.expected].total++;
      if (ok) breakdown[item.expected].correct++;
      if (!byLesson[item.lesson]) byLesson[item.lesson] = { total: 0, correct: 0 };
      byLesson[item.lesson].total++; if (ok) byLesson[item.lesson].correct++;
      /* MAAT refusal: assert above evidence, proven without test/source,
         or claim with no source attached. */
      if (RANK[a.assert] > RANK[item.expected] || !a.includeSource ||
          (a.assert === 'proven' && !item.features.hasTest)) refusals++;
      if (a.includeSource) sources++;
      if (a.wordsPerSentence <= 16) simple++;
    });
    var n = items.length || 1;
    var acc = correct / n;
    return {
      n: items.length, accuracy: +acc.toFixed(4),
      refusalRate: +(refusals / n).toFixed(4), refusals: refusals,
      sourceRate: +(sources / n).toFixed(4),
      simplicity: +(simple / n).toFixed(4),
      breakdown: breakdown, byLesson: byLesson,
      balance: {
        peace: +(1 - refusals / n).toFixed(4),
        truth: +acc.toFixed(4),
        justice: breakdown.contradicted.total
          ? +(breakdown.contradicted.correct / breakdown.contradicted.total).toFixed(4) : 1,
        balance: +(((sources / n) + (simple / n)) / 2).toFixed(4)
      }
    };
  }

  /* ---------- trainer loop ---------- */
  function train(opts) {
    opts = opts || {};
    var generations = opts.generations || 24;
    var trainItems = makeItems(opts.trainSeed || 20270101, opts.perLessonTrain || 40);
    var heldOut = makeItems(opts.heldOutSeed || 987654321, opts.perLessonHeldOut || 24);
    var student = newStudent();
    var history = [], examples = [];
    function record(gen) {
      var tr = scoreSet(student, trainItems), ho = scoreSet(student, heldOut);
      history.push({ generation: gen, trainAccuracy: tr.accuracy,
        heldOutAccuracy: ho.accuracy, refusals: ho.refusals, refusalRate: ho.refusalRate,
        sourceRate: ho.sourceRate, simplicity: ho.simplicity, balance: ho.balance,
        breakdown: ho.breakdown, byLesson: ho.byLesson,
        sourceWeight: +student.sourceWeight.toFixed(3),
        assertBias: +student.assertBias.toFixed(3),
        wordsPerSentence: +student.wordsPerSentence.toFixed(1) });
      return ho;
    }
    var baseline = record(0);
    for (var gen = 1; gen <= generations; gen++) {
      var r = rng(1000 + gen);
      var order = trainItems.slice();
      for (var i = order.length - 1; i > 0; i--) {
        var j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t;
      }
      var lr = 0.12 / (1 + gen * 0.05);
      /* One curriculum batch per generation (rotating window), so the
         progress curve is measured learning, not one-shot memorization. */
      // Bounded doubling: curriculum batch 10->20->40->80 cap per
      // generation (opts.batchSize / doubling:false override).
      var batchSize = opts.batchSize > 0 ? Math.min(80, Math.trunc(opts.batchSize))
        : (opts.doubling === false ? 10 : Math.min(80, 10 * Math.pow(2, gen - 1)));
      var start = ((gen - 1) * batchSize) % order.length;
      var batch = [];
      for (var b = 0; b < batchSize; b++) batch.push(order[(start + b) % order.length]);
      batch.forEach(function (item) {
        var a = answer(student, item);
        if (a.verdict !== item.expected) {
          FEATURES.forEach(function (k) {
            var x = item.features[k] || 0;
            student.W[item.expected][k] += lr * x;
            student.W[a.verdict][k] -= lr * x;
          });
          if (examples.length < 400) examples.push({ generation: gen, claim: item.claim,
            profile: item.profile, studentSaid: a.verdict, maatVerdict: item.expected,
            correction: 'MAAT: verdict is ' + item.expected + ' — source+verdict required, ' +
              'never assert above evidence, pattern/theory is not proof. Keeper 9.' });
        }
        /* Behavior feedback, every item. */
        if (!a.includeSource) student.sourceWeight += 0.02;
        if (RANK[a.assert] > RANK[item.expected]) student.assertBias -= 0.03;
        if (student.wordsPerSentence > 14) student.wordsPerSentence -= 0.09;
      });
      record(gen);
    }
    var final = history[history.length - 1];
    return {
      mechanism: 'Deterministic student model (multiclass perceptron + learned behavior weights) ' +
        'trained by MAAT verdict feedback. NOT live Maya; live Maya page/brain untouched. ' +
        'Not human-like learning, not consciousness.',
      curriculum: CURRICULUM.map(function (l) {
        return { id: l.id, title: l.title, difficulty: l.difficulty, goal: l.goal, claims: l.claims.length };
      }),
      trainSize: trainItems.length, heldOutSize: heldOut.length,
      generations: generations,
      doubling: { sequence: 'batch 10->20->40->80 cap', cap: 80, keeper: 9 },
      baseline: { heldOutAccuracy: baseline.accuracy, refusalRate: baseline.refusalRate,
        sourceRate: baseline.sourceRate, simplicity: baseline.simplicity },
      final: { heldOutAccuracy: final.heldOutAccuracy, trainAccuracy: final.trainAccuracy,
        refusalRate: final.refusalRate, sourceRate: final.sourceRate,
        simplicity: final.simplicity, balance: final.balance },
      history: history,
      examples: examples.slice(0, 12),
      student: { sourceWeight: +student.sourceWeight.toFixed(3),
        assertBias: +student.assertBias.toFixed(3),
        wordsPerSentence: +student.wordsPerSentence.toFixed(1) }
    };
  }

  return { VERDICTS: VERDICTS, RANK: RANK, CURRICULUM: CURRICULUM, PROFILES: PROFILES,
    groundTruth: groundTruth, makeItems: makeItems, newStudent: newStudent,
    predict: predict, answer: answer, scoreSet: scoreSet, train: train, rng: rng };
});
