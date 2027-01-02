/* MaatSearchLoop - rotating public search into the MAAT one loop.
   Superconductor 3D LLC. Keeper 9.

   DIRECTION (2027-01-01 18:20): search everywhere/everything
   continuously. Honest form: NOT literally the whole internet.
   Rotating capped batches over public sources/topics, coverage
   expands every run:
     vortex math | conspiracy/UFO/whistleblower | cosmos/time |
     dictionaries/languages | code languages | science
   Public web search APIs / RSS / public pages only. No accounts,
   no posting, no sending. Rate-limited, robots.txt respected,
   429 = stop that host. Anonymous company only; private theory
   and personal names never appear in any outbound query (guard
   rejects them). Inbound claims scored source+verdict by referee
   ceilings; dedup repetitions NEVER inflate a verdict; only new
   source evidence moves a verdict. Active-learning questions
   queue from the most uncertain claims. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MaatSearchLoop = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEEPER = 9;
  var VERDICTS = ['proven', 'documented', 'probable', 'unproven', 'contradicted', 'unfalsifiable'];
  var RANK = { contradicted: 0, unfalsifiable: 1, unproven: 2, probable: 3, documented: 4, proven: 5 };
  var UA = 'MAAT research reader (Superconductor 3D LLC; public sources only)';
  var BATCH_CAP = 6;            // fetches per batch, hard cap
  var HOST_MIN_INTERVAL_MS = 1500;
  var FETCH_TIMEOUT_MS = 12000;
  // Never outbound: personal name / private material markers.
  var PRIVATE_GUARD = ['jawanza', 'charles', 'black star', 'blackstar',
    'private theory', 'essence archive', 'time travel device',
    'maat-human-private', 'superconductor3dllc@gmail'];

  // Rotating topics: generic public queries only.
  var TOPICS = [
    { id: 'vortex-math', queries: ['vortex mathematics doubling circuit', 'Rodin coil mathematics', 'digital root modulo 9 patterns'],
      sources: ['crossref', 'openalex'] },
    { id: 'conspiracy-ufo-whistleblower', queries: ['UAP whistleblower hearing testimony', 'unidentified anomalous phenomena report', 'government UFO disclosure documents'],
      sources: ['archive', 'crossref', 'nasa-rss'] },
    { id: 'cosmos-time', queries: ['time dilation measurement', 'cosmology expansion universe evidence', 'gravitational wave detection'],
      sources: ['crossref', 'openalex', 'nasa-rss'] },
    { id: 'dictionaries-languages', queries: ['maat', 'language family classification', 'dictionary historical linguistics'],
      sources: ['dictionary', 'crossref', 'openalex'] },
    { id: 'code-languages', queries: ['programming language design', 'compiler optimization research', 'formal verification software'],
      sources: ['openalex', 'crossref'] },
    { id: 'science', queries: ['superconductivity research', 'quantum computing error correction', 'photon counting detector'],
      sources: ['crossref', 'openalex', 'nasa-rss'] }
  ];

  function hash(str) {
    var h = 0x811c9dc5, i;
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stripTags(s) {
    return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/\s+/g, ' ').trim();
  }
  function guardQuery(q) {
    var n = ' ' + norm(q) + ' ';
    for (var i = 0; i < PRIVATE_GUARD.length; i++)
      if (n.indexOf(' ' + PRIVATE_GUARD[i]) >= 0 || n.indexOf(PRIVATE_GUARD[i] + ' ') >= 0)
        return { ok: false, reason: 'private-guard: query refused, keeper 9' };
    return { ok: true };
  }

  // Source quality tiers -> verdict ceiling. Existence of a claim
  // in a primary source documents the claim was made, never that
  // extraordinary content is proven.
  function sourceTier(url) {
    var u = String(url || '').toLowerCase();
    if (/\.gov\b|\.mil\b|doi\.org|crossref|openalex|nature\.com|science\.org|nasa\.gov/.test(u)) return { tier: 'primary', ceiling: 'documented' };
    if (/wikipedia\.org|wiktionary\.org|dictionaryapi|\.edu\b|britannica/.test(u)) return { tier: 'reference', ceiling: 'probable' };
    if (/reuters|apnews|bbc\.|nytimes|theguardian/.test(u)) return { tier: 'news', ceiling: 'probable' };
    return { tier: 'open-web', ceiling: 'unproven' };
  }

  function createState() {
    return { format: 'maat-search-loop/1', keeper: KEEPER,
      cursor: 0, queryCursor: {}, batches: 0, fetches: 0,
      claims: [], claimIndex: {}, questions: [], sourcesSeen: {},
      repetitionsIgnored: 0, hostsStopped: {}, lastBatch: null,
      coverage: { topics: {}, sources: {} },
      label: 'rotating public search, capped batches; not literally the whole internet; verdicts never inflate by repetition' };
  }

  // --- public source adapters: programmatic public APIs / RSS ---
  // (Wikipedia/arXiv APIs excluded: their robots.txt disallows the
  // API paths for generic agents; respected, not worked around.)
  function adapterUrl(source, query) {
    var q = encodeURIComponent(query);
    if (source === 'crossref')
      return 'https://api.crossref.org/works?query=' + q + '&rows=5&select=title,abstract,URL';
    if (source === 'openalex')
      return 'https://api.openalex.org/works?search=' + q + '&per-page=5&select=title,abstract_inverted_index,doi,id';
    if (source === 'loc')
      return 'https://www.loc.gov/search/?q=' + q + '&fo=json&c=5';
    if (source === 'archive')
      return 'https://archive.org/advancedsearch.php?q=' + q + '&fl[]=title&fl[]=description&fl[]=identifier&rows=5&output=json';
    if (source === 'dictionary')
      return 'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(String(query).split(' ')[0]);
    if (source === 'nasa-rss')
      return 'https://www.nasa.gov/rss/dyn/breaking_news.rss';
    return null;
  }
  function parseResults(source, body, query) {
    var out = [], i;
    try {
      if (source === 'crossref') {
        var items = (JSON.parse(body).message || {}).items || [];
        for (i = 0; i < items.length; i++)
          out.push({ title: stripTags((items[i].title || [''])[0]),
            text: stripTags(items[i].abstract || ''),
            url: items[i].URL || 'https://api.crossref.org' });
      } else if (source === 'openalex') {
        var works = JSON.parse(body).results || [];
        for (i = 0; i < works.length; i++) {
          var inv = works[i].abstract_inverted_index || {}, words = [];
          Object.keys(inv).forEach(function (w) { inv[w].forEach(function (pos) { words[pos] = w; }); });
          out.push({ title: stripTags(works[i].title || ''),
            text: stripTags(words.join(' ')).slice(0, 600),
            url: works[i].doi || works[i].id || 'https://openalex.org' });
        }
      } else if (source === 'loc') {
        var res = JSON.parse(body).results || [];
        for (i = 0; i < res.length; i++)
          out.push({ title: stripTags(res[i].title || ''),
            text: stripTags([].concat(res[i].description || []).join(' ')),
            url: res[i].url || res[i].id || 'https://www.loc.gov' });
      } else if (source === 'archive') {
        var docs = ((JSON.parse(body).response || {}).docs) || [];
        for (i = 0; i < docs.length; i++)
          out.push({ title: stripTags(docs[i].title || ''),
            text: stripTags([].concat(docs[i].description || []).join(' ')).slice(0, 600),
            url: 'https://archive.org/details/' + (docs[i].identifier || '') });
      } else if (source === 'dictionary') {
        var entries = JSON.parse(body);
        if (Array.isArray(entries)) entries.forEach(function (e) {
          (e.meanings || []).forEach(function (mn) {
            (mn.definitions || []).slice(0, 2).forEach(function (d) {
              out.push({ title: e.word + ' (' + (mn.partOfSpeech || '') + ')',
                text: stripTags(d.definition || ''),
                url: 'https://api.dictionaryapi.dev/api/v2/entries/en/' + e.word });
            });
          });
        });
      } else if (source === 'nasa-rss') {
        var rssItems = String(body).split(/<item>/).slice(1);
        var qwords = norm(query).split(' ').filter(function (w) { return w.length > 3; });
        for (i = 0; i < rssItems.length && out.length < 5; i++) {
          var tt = /<title>([\s\S]*?)<\/title>/.exec(rssItems[i]);
          var dd = /<description>([\s\S]*?)<\/description>/.exec(rssItems[i]);
          var ll = /<link>([\s\S]*?)<\/link>/.exec(rssItems[i]);
          if (!tt) continue;
          var hay = norm(stripTags(tt[1]) + ' ' + stripTags(dd ? dd[1] : ''));
          var rel = qwords.some(function (w) { return hay.indexOf(w) >= 0; });
          if (rel || out.length < 2)
            out.push({ title: stripTags(tt[1]), text: stripTags(dd ? dd[1] : ''),
              url: ll ? stripTags(ll[1]) : 'https://www.nasa.gov' });
        }
      }
    } catch (e) { /* parse failure = no results, never invented */ }
    return out.filter(function (r) { return r.title; });
  }

  // robots.txt: Allow/Disallow longest-match for * / our UA token,
  // consecutive User-agent lines form one group.
  function robotsAllows(robotsTxt, path) {
    var lines = String(robotsTxt || '').split(/\r?\n/);
    var groupApplies = false, inGroup = false, best = null, i, line;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].replace(/#.*$/, '').trim();
      var ua = /^user-agent:\s*(.+)$/i.exec(line);
      if (ua) {
        if (!inGroup) { groupApplies = false; inGroup = true; }
        if (ua[1].trim() === '*' || /maat/i.test(ua[1])) groupApplies = true;
        continue;
      }
      var rule = /^(allow|disallow):\s*(\S*)$/i.exec(line);
      if (rule) {
        inGroup = false;
        if (!groupApplies || !rule[2]) continue;
        if (path.indexOf(rule[2]) === 0 &&
            (!best || rule[2].length > best.len ||
             (rule[2].length === best.len && /^allow$/i.test(rule[1]))))
          best = { len: rule[2].length, allow: /^allow$/i.test(rule[1]) };
      }
    }
    return best ? best.allow : true;
  }

  function extractClaims(result, topicId) {
    var tier = sourceTier(result.url);
    var sentences = (result.title + '. ' + result.text)
      .split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length >= 30 && s.length <= 400; }).slice(0, 3);
    return sentences.map(function (s) {
      var patternOnly = /\b(pattern|numerology|vortex|369|doubling)\b/i.test(s) &&
        !/\b(measured|experiment|observed|data|study|evidence)\b/i.test(s);
      var verdict = patternOnly ? 'unproven' : tier.ceiling;
      if (RANK[verdict] > RANK[tier.ceiling]) verdict = tier.ceiling;
      return { id: hash(norm(s)), text: s, topic: topicId, url: result.url,
        sourceTier: tier.tier, verdict: verdict,
        basis: patternOnly ? 'pattern-only ceiling' : tier.tier + ' source ceiling',
        keeper: KEEPER };
    });
  }

  function ingest(state, claims) {
    var added = 0, dup = 0;
    claims.forEach(function (c) {
      if (state.claimIndex[c.id]) {
        dup++; state.repetitionsIgnored++;
        var prev = state.claimIndex[c.id];
        prev.repetitions = (prev.repetitions || 0) + 1;
        // Repetition NEVER inflates. Only a higher-tier NEW source
        // for the same claim may raise it, capped at that ceiling.
        if (RANK[c.verdict] > RANK[prev.verdict] &&
            RANK[sourceTier(c.url).ceiling] >= RANK[c.verdict]) {
          prev.verdict = c.verdict; prev.basis = 'new ' + c.sourceTier + ' source evidence';
          prev.url = c.url; prev.sourceTier = c.sourceTier;
        }
        return;
      }
      state.claimIndex[c.id] = c; state.claims.push(c); added++;
      if (c.verdict === 'unproven' && state.questions.length < 200)
        state.questions.push({ q: 'What primary source would settle: ' + c.text.slice(0, 140),
          topic: c.topic, uncertainty: 1, status: 'pending', keeper: KEEPER });
    });
    return { added: added, duplicatesIgnored: dup };
  }

  function defaultFetch(url) {
    if (typeof fetch === 'undefined') return Promise.reject(new Error('no fetch in environment'));
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT_MS) : null;
    return fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json, application/rss+xml, text/xml, text/html' },
      signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        return r.text().then(function (body) { return { status: r.status, body: body }; });
      })
      .catch(function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* One capped rotating batch. opts: {fetchImpl, now, batchCap,
     minIntervalMs, generation}. Returns summary; mutates state. */
  function runBatch(state, opts) {
    opts = opts || {};
    var fetchImpl = opts.fetchImpl || defaultFetch;
    var cap = Math.min(opts.batchCap || BATCH_CAP, BATCH_CAP);
    var minInterval = opts.minIntervalMs == null ? HOST_MIN_INTERVAL_MS : opts.minIntervalMs;
    var topic = TOPICS[state.cursor % TOPICS.length];
    var qi = (state.queryCursor[topic.id] || 0) % topic.queries.length;
    var query = topic.queries[qi];
    var guard = guardQuery(query);
    if (!guard.ok) return Promise.resolve({ ok: false, reason: guard.reason, keeper: KEEPER });
    var lastHostAt = {}, robotsCache = {}, fetches = 0, results = 0, errors = [];
    var chain = Promise.resolve();
    var jobs = topic.sources.slice(0, cap);
    jobs.forEach(function (source) {
      chain = chain.then(function () {
        if (fetches >= cap) return;
        var url = adapterUrl(source, query);
        if (!url) return;
        var host = url.replace(/^https?:\/\//, '').split('/')[0];
        if (state.hostsStopped[host]) { errors.push(host + ' stopped (429/robots)'); return; }
        var path = url.replace(/^https?:\/\/[^/]+/, '') || '/';
        var wait = Math.max(0, minInterval - (Date.now() - (lastHostAt[host] || 0)));
        return sleep(wait).then(function () {
          var robotsP = robotsCache[host] != null ? Promise.resolve(robotsCache[host])
            : fetchImpl('https://' + host + '/robots.txt')
                .then(function (r) { return r.status === 200 ? r.body : ''; })
                .catch(function () { return ''; });
          return robotsP.then(function (robots) {
            robotsCache[host] = robots;
            if (!robotsAllows(robots, path)) {
              errors.push(host + ' robots disallows ' + path); return;
            }
            lastHostAt[host] = Date.now(); fetches++; state.fetches++;
            return fetchImpl(url).then(function (r) {
              if (r.status === 429) { state.hostsStopped[host] = '429'; errors.push(host + ' 429 stop'); return; }
              if (r.status !== 200) { errors.push(host + ' HTTP ' + r.status); return; }
              var found = parseResults(source, r.body, query);
              results += found.length;
              state.sourcesSeen[source] = (state.sourcesSeen[source] || 0) + 1;
              state.coverage.sources[source] = true;
              var claims = [];
              found.forEach(function (res) { claims = claims.concat(extractClaims(res, topic.id)); });
              var ing = ingest(state, claims);
              state._lastIngest = ing;
            }).catch(function (e) { errors.push(host + ' ' + String(e && e.message || e).slice(0, 80)); });
          });
        });
      });
    });
    return chain.then(function () {
      state.cursor++; state.queryCursor[topic.id] = qi + 1; state.batches++;
      state.coverage.topics[topic.id] = (state.coverage.topics[topic.id] || 0) + 1;
      var byVerdict = {}; VERDICTS.forEach(function (v) { byVerdict[v] = 0; });
      state.claims.forEach(function (c) { byVerdict[c.verdict]++; });
      state.lastBatch = { topic: topic.id, query: query, fetches: fetches,
        results: results, errors: errors, generation: opts.generation || null,
        at: new Date().toISOString(), keeper: KEEPER };
      return summary(state);
    });
  }

  function summary(state) {
    var byVerdict = {}; VERDICTS.forEach(function (v) { byVerdict[v] = 0; });
    state.claims.forEach(function (c) { byVerdict[c.verdict]++; });
    return { ok: true, keeper: KEEPER, batches: state.batches,
      fetches: state.fetches, claims: state.claims.length, byVerdict: byVerdict,
      questionsPending: state.questions.filter(function (q) { return q.status === 'pending'; }).length,
      repetitionsIgnored: state.repetitionsIgnored,
      topicsCovered: Object.keys(state.coverage.topics).length,
      topicsTotal: TOPICS.length,
      sourcesCovered: Object.keys(state.coverage.sources).length,
      nextTopic: TOPICS[state.cursor % TOPICS.length].id,
      lastBatch: state.lastBatch,
      label: state.label };
  }
  function report(state) {
    var s = summary(state || createState());
    return 'MAAT search loop: batches ' + s.batches + ', fetches ' + s.fetches +
      ', claims ' + s.claims + ' ' + JSON.stringify(s.byVerdict) +
      ', questions pending ' + s.questionsPending +
      ', repetitions ignored ' + s.repetitionsIgnored +
      ', coverage topics ' + s.topicsCovered + '/' + s.topicsTotal +
      ' sources ' + s.sourcesCovered + ', next ' + s.nextTopic +
      ' — rotating public search capped batches, not literally the whole internet, keeper 9';
  }

  return { KEEPER: KEEPER, TOPICS: TOPICS, BATCH_CAP: BATCH_CAP,
    createState: createState, runBatch: runBatch, summary: summary,
    report: report, guardQuery: guardQuery, robotsAllows: robotsAllows,
    sourceTier: sourceTier, extractClaims: extractClaims, ingest: ingest,
    parseResults: parseResults, adapterUrl: adapterUrl };
});
