/* Gate Zone: Revision section — a flexible PDF viewer for revision.
   Add ANY revision PDF for any subject (Revision > "+ Add PDFs", or drag PDFs onto the page).
   On upload the PDF is read once to find its topics (from its bookmarks, or from its headings, or by page groups),
   and a topic-by-topic checklist is made for it. Each topic opens full-fit in the page, with ticks for what you
   have revised, night reading, a "Practise this subject" button and a full-screen Focus mode (Esc to leave).
   PDFs stay in this browser (IndexedDB) on this device only; nothing is uploaded anywhere.
   Rendering uses pdf.js (loaded from cdnjs the first time Revision is opened).
   Loaded with ONE line at the end of practice.html:  <script src="gz-revision.js"></script> */
(function () {
  if (window.__gzRev) return; window.__gzRev = 1;

  var AV = 3;                                   /* topic-detection version: older PDFs are re-read once */
  var ORDER = ['ai', 'calculus_optimization', 'dbms', 'dsa', 'linear_algebra', 'ml', 'probability_statistics'];
  var NAMES = { ai: ['Artificial Intelligence', 'AI'], calculus_optimization: ['Calculus & Optimization', 'Calculus'], dbms: ['Database Management', 'DBMS'],
    dsa: ['Programming, DSA & Algorithms', 'DSA'], linear_algebra: ['Linear Algebra', 'Linear algebra'], ml: ['Machine Learning', 'ML'],
    probability_statistics: ['Probability & Statistics', 'Probability'] };
  var KEYS = {
    ai: /artificial|(?:^|[^a-z])ai(?:[^a-z]|$)/,
    calculus_optimization: /calculus|optimi[sz]ation|derivative|integral/,
    dbms: /dbms|database|\bsql\b|relational|normali[sz]ation/,
    dsa: /\bdsa\b|data.?structures?|algorithm|programming|python/,
    linear_algebra: /linear.?algebra|matri(?:x|ces)|eigen|vector space/,
    ml: /machine.?learning|(?:^|[^a-z])ml(?:[^a-z]|$)|regression|neural/,
    probability_statistics: /probabilit|statistic|distribution|random variable/
  };
  var GUESS_ORDER = ['linear_algebra', 'calculus_optimization', 'ml', 'ai', 'probability_statistics', 'dbms', 'dsa'];
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var SRC = { bookmarks: "from the PDF's bookmarks", headings: 'found from its headings', pages: 'grouped by pages (no headings found)' };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var jget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var jset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  var S = Object.assign({ sub: 'ai', did: '', sheet: 0, pos: {}, invert: false }, jget('gz-rev-state-v2', {}));
  var DONE = jget('gz-rev-done-v2', {});        /* pdf id -> { topic index: true } */
  var DOCS = [];                                /* meta of every PDF on this device (no file data) */
  var docs = {};                                /* pdf id -> opened pdf.js document */
  var token = 0, q = '', note = '', io = null, upg = null;
  var focus = false, wasParent = null, wasNext = null;
  var sec;
  var saveS = function () { jset('gz-rev-state-v2', S); };

  /* ------------------------------------------------------------ storage: PDFs stay in this browser */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, no) {
      var r = indexedDB.open('gz-revision', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('pdfs'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('pdfs', mode), s = t.objectStore('pdfs'), r = fn(s); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { no(t.error); }; }); });
  }
  var dbGet = function (k) { return tx('readonly', function (s) { return s.get(k); }); };
  var dbPut = function (k, v) { return tx('readwrite', function (s) { return s.put(v, k); }); };
  var dbDel = function (k) { return tx('readwrite', function (s) { return s.delete(k); }); };
  var dbKeys = function () { return tx('readonly', function (s) { return s.getAllKeys(); }); };

  /* ------------------------------------------------------------ pdf.js (loaded on first use) */
  var libp = null;
  function lib() {
    if (libp) return libp;
    libp = new Promise(function (ok, no) {
      if (window.pdfjsLib) return ok(window.pdfjsLib);
      var s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
      s.onload = function () {
        var L = window.pdfjsLib;
        fetch(PDFJS + 'pdf.worker.min.js').then(function (r) { return r.blob(); })
          .then(function (b) { L.GlobalWorkerOptions.workerSrc = URL.createObjectURL(b); ok(L); })
          .catch(function () { L.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(L); });
      };
      s.onerror = function () { libp = null; no(new Error('Could not load the PDF viewer (pdf.js). Check your internet connection.')); };
      document.head.appendChild(s);
    });
    return libp;
  }
  async function openDoc(id) {
    if (docs[id]) return docs[id];
    var rec = await dbGet(id); if (!rec) return null;
    var L = await lib(), buf = await rec.blob.arrayBuffer();
    docs[id] = await L.getDocument({ data: new Uint8Array(buf) }).promise;
    return docs[id];
  }

  /* ------------------------------------------------------------ reading a PDF: subject and topics */
  var clean = function (t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 90); };

  async function guessSub(pdf, name) {
    var nm = name.toLowerCase().replace(/\.pdf$/, ''), i, k;
    for (i = 0; i < GUESS_ORDER.length; i++) if (KEYS[GUESS_ORDER[i]].test(nm)) return GUESS_ORDER[i];
    var txt = '';
    for (i = 1; i <= Math.min(6, pdf.numPages); i++) {
      try { var tc = await (await pdf.getPage(i)).getTextContent(); txt += ' ' + tc.items.map(function (x) { return x.str; }).join(' '); } catch (e) {}
    }
    txt = txt.toLowerCase();
    var best = '', bc = 1;
    GUESS_ORDER.forEach(function (k) { var m = txt.match(new RegExp(KEYS[k].source, 'g')), c = m ? m.length : 0; if (c > bc) { bc = c; best = k; } });
    return best;
  }

  async function fromOutline(pdf, dims) {
    var ol = await pdf.getOutline(); if (!ol || !ol.length) return null;
    var out = [];
    async function walk(items, lvl) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i], dest = it.dest;
        try {
          if (typeof dest === 'string') dest = await pdf.getDestination(dest);
          if (Array.isArray(dest)) {
            var idx = (dest[0] && typeof dest[0] === 'object') ? await pdf.getPageIndex(dest[0]) : dest[0];
            if (typeof idx === 'number' && dims[idx]) {
              var top = null, m = dest[1] && dest[1].name;
              if (m === 'XYZ') top = dest[3]; else if (m === 'FitH' || m === 'FitBH') top = dest[2];
              var H = dims[idx][1], y = (typeof top === 'number') ? Math.max(0, Math.min(H, H - top - 4)) : 0;
              if (clean(it.title)) out.push({ t: clean(it.title), p: idx + 1, y: Math.round(y), l: lvl });
            }
          }
        } catch (e) {}
        if (it.items && it.items.length && lvl < 2) await walk(it.items, lvl + 1);
      }
    }
    await walk(ol, 0);
    var lim = 150, mx = 2;
    while (out.length > lim && mx > 0) { mx--; out = out.filter(function (x) { return x.l <= mx; }); }
    return out;
  }

  async function fromHeadings(pdf, dims, prog) {
    var n = pdf.numPages, all = [], cnt = {}, i;
    for (i = 1; i <= n; i++) {
      if (prog) prog(i, n);
      var pg = await pdf.getPage(i), tc; try { tc = await pg.getTextContent(); } catch (e) { continue; }
      var H = dims[i - 1][1], its = [];
      tc.items.forEach(function (x) {
        if (!x.str || !x.str.trim()) return;
        var t = x.transform, sz = Math.round(Math.hypot(t[0], t[1]) * 2) / 2; if (!sz) return;
        its.push({ s: x.str, x: t[4], y: t[5], w: x.width || 0, sz: sz }); cnt[sz] = (cnt[sz] || 0) + x.str.length;
      });
      its.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var rows = [], cur = null;
      its.forEach(function (it) { if (cur && Math.abs(cur.y - it.y) < cur.sz * 0.4) cur.items.push(it); else { cur = { y: it.y, sz: it.sz, items: [it] }; rows.push(cur); } });
      rows.forEach(function (r) {
        r.items.sort(function (a, b) { return a.x - b.x; });
        var txt = '', end = null, big = r.items[0];
        r.items.forEach(function (it) { if (end !== null && it.x - end > it.sz * 0.2) txt += ' '; txt += it.s; end = it.x + it.w; if (it.s.length > big.s.length) big = it; });
        all.push({ p: i, top: H - r.y - big.sz, sz: big.sz, text: clean(txt) });
      });
    }
    var body = 0, bc = 0; Object.keys(cnt).forEach(function (k) { if (cnt[k] > bc) { bc = cnt[k]; body = +k; } });
    if (!body) return [];
    var seen = {};
    all.forEach(function (r) { var k = r.text.toLowerCase().replace(/\d+/g, '#'); (seen[k] = seen[k] || {})[r.p] = 1; });
    var heads = all.filter(function (r) {
      if (r.sz < body * 1.2 || r.text.length < 3 || r.text.length > 110 || !/[A-Za-z]/.test(r.text)) return false;
      var k = r.text.toLowerCase().replace(/\d+/g, '#'); return Object.keys(seen[k]).length <= Math.max(3, n * 0.25);
    });
    var merged = [];
    heads.forEach(function (h) {
      var pr = merged[merged.length - 1];
      if (pr && pr.p === h.p && pr.sz === h.sz && h.top - pr.top < h.sz * 2.4 && h.top >= pr.top) pr.text = clean(pr.text + ' ' + h.text);
      else merged.push({ p: h.p, top: h.top, sz: h.sz, text: h.text });
    });
    merged = merged.filter(function (h) { return /^[A-Z0-9]/.test(h.text) && !/\u00a9|copyright|all rights|www\.|\.com\b/i.test(h.text); });
    var later = merged.filter(function (h) { return h.p > 1; });          /* cover page lines are not topics */
    if (later.length >= 3) merged = later;
    var numRe = /^(?:\d{1,3}(?:[\s.:)\-\u2013\u2014]|$)|(?:chapter|unit|module|section|part|lesson|topic)\s+\d+)/i;
    var nums = merged.filter(function (h) { return numRe.test(h.text); });
    if (nums.length >= 3 && nums.length >= merged.length * 0.25) {        /* numbered headings are the real topics */
      var byz = {}; nums.forEach(function (h) { byz[h.sz] = (byz[h.sz] || 0) + 1; });
      var bz = 0, bn = 0; Object.keys(byz).forEach(function (k) { if (byz[k] > bn || (byz[k] === bn && +k > bz)) { bn = byz[k]; bz = +k; } });
      merged = nums.filter(function (h) { return h.sz === bz; });
    }
    var sizes = merged.map(function (h) { return h.sz; }).filter(function (v, k, a) { return a.indexOf(v) === k; }).sort(function (a, b) { return b - a; }).slice(0, 3);
    merged = merged.filter(function (h) { return sizes.indexOf(h.sz) >= 0; });
    while (merged.length > Math.max(40, n * 2) && sizes.length > 1) { var drop = sizes.pop(); merged = merged.filter(function (h) { return h.sz !== drop; }); }
    return merged.map(function (h) { return { t: h.text, p: h.p, y: Math.round(Math.max(0, h.top - 4)), l: sizes.indexOf(h.sz) }; });
  }

  function chunks(n, dims) {
    var out = [], step = n <= 8 ? 1 : 5;
    for (var a = 1; a <= n; a += step) { var b = Math.min(n, a + step - 1); out.push({ t: a === b ? 'Page ' + a : 'Pages ' + a + '\u2013' + b, p: a, y: 0, l: 0 }); }
    return out;
  }

  async function analyse(pdf, prog) {
    var n = pdf.numPages, dims = [], i;
    for (i = 1; i <= n; i++) { var v = (await pdf.getPage(i)).view; dims.push([Math.round(v[2] - v[0]), Math.round(v[3] - v[1])]); }
    var T = null, src = '';
    try { T = await fromOutline(pdf, dims); } catch (e) { T = null; }
    if (T && T.length >= 3) src = 'bookmarks';
    else {
      var H = null; try { H = await fromHeadings(pdf, dims, prog); } catch (e) { H = null; }
      if (H && H.length >= 3) { T = H; src = 'headings'; }
      else if (T && T.length >= 2) src = 'bookmarks';
      else { T = chunks(n, dims); src = 'pages'; }
    }
    T.sort(function (a, b) { return a.p - b.p || a.y - b.y; });
    var out = [];
    T.forEach(function (t) { var pr = out[out.length - 1]; if (pr && pr.p === t.p && Math.abs(pr.y - t.y) < 6) return; out.push(t); });
    finishTopics(out);
    return { dims: dims, topics: out, src: src };
  }

  /* ------------------------------------------------------------ organising topics: numbers and subject groups */
  function finishTopics(out) {
    out.forEach(function (t) {
      var m = /^(\d{1,3})[\s.:)\-\u2013\u2014]+(.+)$/.exec(t.t);
      if (m) { t.n = +m[1]; t.t = clean(m[2]); }                     /* keep the booklet's own topic number */
    });
    var intro = function (t) { return t.n === 0 || /^(how to use|about (this|the)|preface|foreword|contents|table of contents|start here|read me|welcome|acknowledg|introduction$)/i.test(t.t); };
    while (out.length > 2 && intro(out[0])) out.shift();            /* start from the first real topic */
    return out;
  }
  var QUICK = /formula|reference|trap|rapid|fire|self.?test|cheat|fact sheet|quick|checklist|mistake|mock|summary|one.?page|last.?minute/;
  var FOUND = /introduction|overview|basics|setup|foundation|notation|preliminar|prerequisite/;
  var TAX = {
    ml: [['Unsupervised learning', /unsupervised|cluster|k-?means|hierarch|pca|principal component|dimension|singular value|svd|mixture|em algorithm/],
         ['Neural networks', /neural|perceptron|mlp|backprop|deep|activation/],
         ['Classification', /logistic|classif|k-?nearest|\bknn\b|naive bayes|discriminant|\blda\b|svm|support vector|decision tree|random forest|ensemble|boosting|bagging|confusion|precision|roc/],
         ['Regression', /regression|least squares|ridge|lasso|elastic/],
         ['Model selection & evaluation', /validation|model selection|bias|variance|overfit|generali[sz]|regulari[sz]|evaluation/]],
    ai: [['Search', /search|bfs|dfs|a\*|heuristic|minimax|alpha|pruning|adversarial|uniform.?cost|deepening|greedy|local search|hill|game/],
         ['Logic', /logic|resolution|cnf|horn|unification|skolem|entail|propositional|predicate|chaining|knowledge base/],
         ['Reasoning under uncertainty', /bayes|probab|uncertain|d-?separation|independence|variable elimination|sampling|markov|inference/]],
    calculus_optimization: [['Functions', /functions? of|composition|inverses?|standard functions|symmetr/],
         ['Limits & continuity', /limit|continu|epsilon|squeeze|l.?h[o\u00f4]pital|asymptot/],
         ['Optimisation', /maxim|minim|extrema|optimi[sz]|convex|critical point|stationary|descent|newton|lagrange|constrain/],
         ['Multivariable calculus', /partial|gradient|jacobian|hessian|multivariable|several variables|directional/],
         ['Differentiation', /deriv|differenti|chain rule|tangent|rolle|mean value|taylor|maclaurin|series/],
         ['Integration', /integra|area|improper|beta|gamma/]],
    dbms: [['Data warehousing', /warehouse|olap|etl|star|snowflake|cube|mining|fact table/],
         ['Normalisation & design', /normali|functional dependenc|decomposition|bcnf|3nf|2nf|1nf|armstrong|closure|lossless|dependency preserving/],
         ['Relational algebra & calculus', /relational algebra|relational calculus|\balgebra\b|projection|selection|join/],
         ['SQL', /sql|quer(y|ies)|select|aggregate|group by|nested|subquer|view|trigger|stored/],
         ['Transactions & concurrency', /transaction|concurren|serializab|lock|2pl|acid|recover|schedule|deadlock|timestamp/],
         ['Storage & indexing', /index|b\+?-?tree|hash|storage|file org|disk|buffer/],
         ['ER & relational model', /entity|relationship|relational model|keys?\b|schema|constraint|integrity|e-?r\b/]],
    dsa: [['Complexity', /complexity|asymptotic|big.?o|recurrence|master theorem|amortized/],
         ['Graphs', /graph|bfs|dfs|breadth|depth|topolog|shortest|dijkstra|bellman|floyd|spanning|kruskal|prim/],
         ['Sorting & searching', /sort|search|merge|quick|counting|radix/],
         ['Algorithm design', /greedy|dynamic programming|divide|backtrack|recursion|memo/],
         ['Data structures', /array|linked|stack|queue|tree|bst|heap|hash|trie|avl|priority/],
         ['Python', /python|names|objects|identity|numbers|operators|strings?|lists?|tuples?|sets?|dictionar|loops?|comprehension|functions?|scope|closure|lambda|aliasing|copying|arguments?/]],
    linear_algebra: [['Eigenvalues & eigenvectors', /eigen|diagonali[sz]|characteristic|cayley|spectral|similar/],
         ['Orthogonality', /orthogon|projection|gram|schmidt|least squares|\bqr\b|inner product|norm/],
         ['SVD & decompositions', /svd|singular|decomposition|pca|positive definite|quadratic form/],
         ['Vector spaces', /vector space|subspace|span|independen|basis|dimension|null ?space|column space|row space|fundamental|rank|nullity/],
         ['Determinants', /determinant/],
         ['Solving Ax = b', /system|linear equation|elimination|pivot|echelon|gauss|row reduc|\blu\b|ldu|permutation|solving/],
         ['Matrices', /matri|inverse|transpose|operations|trace/]],
    probability_statistics: [['Limit theorems', /limit theorem|\bclt\b|law of large|chebyshev|markov inequality|convergence/],
         ['Statistics', /estimat|hypothesis|confidence|\btest|mle|likelihood|sampling|p-?value|chi|anova|regression/],
         ['Expectation & moments', /expect|variance|moment|covariance|correlation|generating/],
         ['Random variables & distributions', /random variable|distribution|binomial|poisson|normal|gaussian|uniform|exponential|geometric|pmf|pdf|cdf|joint|marginal/],
         ['Basic probability', /probab|sample space|event|axiom|counting|permutation|combination|conditional|bayes|independen/]]
  };
  function groupsOf(d) {                 /* group label per topic, or null when the PDF has no clear grouping */
    var key = d.sub + ':' + d.topics.length;
    if (d._gk === key) return d._g;
    var T = d.topics, rules = TAX[d.sub] || [], g = null, hit = 0, prev = '';
    if (T.length >= 4 && T.every(function (t) { return !t.l; })) {
      g = T.map(function (t) {
        var x = t.t.toLowerCase(), name = '';
        if (QUICK.test(x)) name = 'Quick revision';
        else { for (var r = 0; r < rules.length; r++) if (rules[r][1].test(x)) { name = rules[r][0]; break; } if (!name && FOUND.test(x)) name = 'Foundations'; }
        if (name) hit++; else name = prev;
        prev = name; return name;
      });
      if (!hit) g = null; else { var f = g.filter(Boolean)[0]; g = g.map(function (x) { return x || (QUICK.test(T[0].t.toLowerCase()) ? f : 'Foundations'); }); }
    }
    d._gk = key; d._g = g; return g;
  }

  /* ------------------------------------------------------------ add / move / remove PDFs */
  function metaOf(r, id) { return { id: id, name: r.name, size: r.size, pages: r.pages, at: r.at || 0, sub: r.sub || (ORDER.indexOf(id) >= 0 ? id : 'ai'), topics: r.topics, dims: r.dims, src: r.src, av: r.av }; }

  async function addFiles(files, force) {
    var L = await lib(), msgs = [], first = null;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      try {
        if (!/\.pdf$/i.test(f.name) && !/pdf$/i.test(f.type || '')) { msgs.push('\u2717 ' + f.name + ': not accepted. Only revision PDFs for the GATE DA subjects can be added here.'); continue; }
        if (DOCS.some(function (d) { return d.name === f.name && d.size === f.size; })) { msgs.push('\u2022 ' + f.name + ' is already added.'); continue; }
        note = msgs.concat(['Checking ' + f.name + '\u2026']).join('\n'); showNote();
        var buf = await f.arrayBuffer(), head = new Uint8Array(buf.slice(0, 5));
        if (String.fromCharCode.apply(null, head) !== '%PDF-') { msgs.push('\u2717 ' + f.name + ': not accepted. This is not a real PDF file.'); continue; }
        var pdf = await L.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
        var found = await guessSub(pdf, f.name);
        if (!found) { msgs.push('\u2717 ' + f.name + ': not accepted. It does not look like revision material for AI, Calculus, DBMS, DSA, Linear Algebra, ML or Probability. If it is, put the subject in the file name and add it again.'); pdf.destroy(); continue; }
        var sub = force || found;
        var a = await analyse(pdf, function (p, n) { note = msgs.concat(['Reading ' + f.name + ' \u2014 page ' + p + ' of ' + n + '\u2026']).join('\n'); showNote(); });
        var id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        var rec = { id: id, name: f.name, size: f.size, pages: pdf.numPages, at: Date.now() + i, sub: sub, topics: a.topics, dims: a.dims, src: a.src, av: AV, blob: new Blob([buf], { type: 'application/pdf' }) };
        await dbPut(id, rec);
        var m = metaOf(rec, id); DOCS.push(m); if (!first) first = m;
        msgs.push('\u2713 ' + f.name + ' \u2192 ' + NAMES[sub][0] + ' \u00b7 ' + a.topics.length + ' topics ' + SRC[a.src] );
        pdf.destroy();
      } catch (e) { msgs.push('\u2717 ' + f.name + ': ' + String((e && e.message) || e).slice(0, 90)); }
    }
    if (first) { S.sub = first.sub; S.did = first.id; S.sheet = 0; S.pos[first.id] = 0; saveS(); }
    note = msgs.join('\n'); render(true);
  }

  async function moveDoc(sub) {
    var d = curDoc(); if (!d || !NAMES[sub]) return;
    var rec = await dbGet(d.id); if (rec) { rec.sub = sub; await dbPut(d.id, rec); }
    d.sub = sub; S.sub = sub; S.did = d.id; saveS();
    note = 'Moved "' + d.name + '" to ' + NAMES[sub][0] + '.'; render(true);
  }
  async function removeDoc() {
    var d = curDoc(); if (!d) return;
    if (!confirm('Remove "' + d.name + '" from this device? Its checklist is deleted too.')) return;
    try { await dbDel(d.id); } catch (e) {}
    if (docs[d.id]) { try { docs[d.id].destroy(); } catch (e) {} delete docs[d.id]; }
    delete DONE[d.id]; jset('gz-rev-done-v2', DONE); delete S.pos[d.id];
    DOCS = DOCS.filter(function (x) { return x.id !== d.id; }); S.did = ''; S.sheet = 0; saveS();
    note = 'Removed "' + d.name + '".'; render(true);
  }
  function upgrade() {          /* PDFs added by the older version have no topic list yet: build it once */
    if (upg) return upg;
    var todo = DOCS.filter(function (d) { return !d.topics; }); if (!todo.length) return null;
    upg = (async function () {
      for (var i = 0; i < todo.length; i++) {
        var d = todo[i];
        try {
          note = 'Preparing topics for ' + d.name + '\u2026'; showNote();
          var pdf = await openDoc(d.id), a = await analyse(pdf), rec = await dbGet(d.id);
          d.topics = a.topics; d.dims = a.dims; d.src = a.src; d.av = AV;
          rec.id = d.id; rec.sub = d.sub; rec.topics = a.topics; rec.dims = a.dims; rec.src = a.src; rec.av = AV; await dbPut(d.id, rec);
        } catch (e) { console.warn('[gz-revision]', e); d.dims = []; for (var k = 0; k < (d.pages || 1); k++) d.dims.push([595, 842]); d.topics = chunks(d.pages || 1, d.dims); d.src = 'pages'; }
      }
      note = ''; upg = null; render(true);
    })();
    return upg;
  }

  /* ------------------------------------------------------------ small helpers */
  function docsOf(sub) { return DOCS.filter(function (d) { return d.sub === sub; }).sort(function (a, b) { return a.at - b.at; }); }
  function curDoc() {
    var l = docsOf(S.sub); if (!l.length) return null;
    var d = l.filter(function (x) { return x.id === S.did; })[0];
    if (!d) { d = l[0]; S.did = d.id; S.sheet = S.pos[d.id] || 0; }
    return d;
  }
  function doneCount(d) { var m = DONE[d.id] || {}, c = 0; (d.topics || []).forEach(function (_, i) { if (m[i]) c++; }); return c; }
  function stats(sub) { var n = 0, t = 0; docsOf(sub).forEach(function (d) { t += (d.topics || []).length; n += doneCount(d); }); return [n, t]; }
  function switchDoc(id) { var d = DOCS.filter(function (x) { return x.id === id; })[0]; if (!d) return; S.sub = d.sub; S.did = id; S.sheet = S.pos[id] || 0; saveS(); }
  function range(d, i) {
    var a = d.topics[i], b = d.topics[i + 1], last = b ? (b.y < 30 && b.p > a.p ? b.p - 1 : b.p) : d.pages;
    last = Math.max(a.p, last); return a.p === last ? 'page ' + a.p : 'pages ' + a.p + '\u2013' + last;
  }
  function segs(d, i) {
    var a = d.topics[i], b = d.topics[i + 1], out = [], ep = b ? b.p : d.pages, ey = b ? b.y : d.dims[d.pages - 1][1];
    for (var p = a.p; p <= ep; p++) {
      var dm = d.dims[p - 1] || [595, 842], y0 = p === a.p ? a.y : 0, y1 = p === ep ? ey : dm[1];
      if (y1 - y0 > 8) out.push({ p: p, y0: y0, y1: y1, w: dm[0] });
    }
    if (!out.length) { var dm0 = d.dims[a.p - 1] || [595, 842]; out.push({ p: a.p, y0: 0, y1: dm0[1], w: dm0[0] }); }
    return out;
  }

  /* ------------------------------------------------------------ the page */
  function build() {
    sec = document.createElement('section'); sec.id = 'revision'; sec.className = 'page hide';
    sec.innerHTML =
      '<div class="eyebrow">REVISE WITHOUT LEAVING</div>' +
      '<div class="library-top"><div><h1 class="page-title">Revision</h1><p class="lede">Add any revision PDF. Its topics and a revision checklist are made for you.</p></div></div>' +
      '<div id="rev-chips" class="rev-chips"></div><pre id="rev-note" class="rev-note" hidden></pre>' +
      '<div id="rev-body"></div>' +
      '<input type="file" id="rev-file" accept="application/pdf,.pdf" multiple hidden><input type="file" id="rev-file1" accept="application/pdf,.pdf" multiple hidden>';
    var content = document.querySelector('.content') || document.querySelector('main');
    content.appendChild(sec);
    var st = document.createElement('style');
    st.textContent = `
#nav-revision{--ic:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 3h9l4 4v14H6z'/%3E%3Cpath d='M14 3v5h5'/%3E%3Cpath d='M9 13h6M9 17h6'/%3E%3C/svg%3E")}
.rev-chips{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 14px;align-items:center}
.rev-chip{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font:500 14px 'IBM Plex Sans',sans-serif;transition:.18s}
.rev-chip:hover{border-color:var(--pen)}.rev-chip.on{border-color:var(--pen);background:rgba(59,130,246,.18);box-shadow:inset 0 0 0 1px var(--pen)}
.rev-chip small{color:var(--muted);font:500 11.5px 'IBM Plex Mono',monospace}.rev-chip .dot{width:8px;height:8px;border-radius:50%;background:var(--muted);opacity:.5}.rev-chip .dot.ok{background:var(--ok);opacity:1}
.rev-add{margin-left:auto;padding:9px 16px;border-radius:12px;border:1px solid var(--pen);background:transparent;color:var(--pen);cursor:pointer;font:600 13.5px 'IBM Plex Sans',sans-serif}
.rev-note{white-space:pre-wrap;margin:0 0 12px;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);font:500 13px/1.6 'IBM Plex Sans',sans-serif}
.rev-empty{padding:34px 24px;border-radius:16px;border:1px dashed var(--pen);background:var(--card);text-align:center}
.rev-empty h3{margin:0 0 6px;font-size:20px}.rev-empty p{margin:0 auto 16px;max-width:560px;color:var(--muted);line-height:1.6}
.rev-btn{padding:11px 20px;border-radius:12px;border:0;cursor:pointer;font:600 14.5px 'IBM Plex Sans',sans-serif;color:var(--pen-ink);background:var(--pen)}
.rev-btn.ghost{border:1px solid var(--line);background:transparent;color:var(--ink)}.rev-btn:disabled{opacity:.4;cursor:default}
.rev-app{display:grid;grid-template-columns:minmax(260px,330px) minmax(0,1fr);gap:18px;align-items:start}
@media(max-width:900px){.rev-app{grid-template-columns:1fr}}
.rev-list{border:1px solid var(--line);border-radius:16px;background:var(--card);padding:12px;position:sticky;top:98px;max-height:calc(100vh - 118px);overflow:auto}
@media(max-width:900px){.rev-list{position:static;max-height:360px}}
.rev-doc{margin:0 0 10px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.rev-doc select{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:500 13px 'IBM Plex Sans',sans-serif;text-overflow:ellipsis}
.rev-doc option{background:#111;color:#fff}
.rev-docrow{display:flex;gap:6px;margin-top:6px}.rev-docrow select{flex:1}
.rev-docrow button{padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--muted);cursor:pointer;font:600 12.5px 'IBM Plex Sans',sans-serif}.rev-docrow button:hover{border-color:var(--bad,#f87171);color:var(--bad,#f87171)}
.rev-src{margin:7px 2px 0;color:var(--muted);font:500 11.5px 'IBM Plex Mono',monospace}
.rev-list input{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:500 14px 'IBM Plex Sans',sans-serif;margin-bottom:8px}
.rev-prog{display:flex;align-items:center;gap:10px;font:500 12.5px 'IBM Plex Mono',monospace;color:var(--muted);margin:2px 2px 8px}
.rev-prog i{flex:1;height:6px;border-radius:6px;background:var(--line);overflow:hidden}.rev-prog i b{display:block;height:100%;background:var(--ok);border-radius:6px;transition:width .3s}
.rev-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 8px;border-radius:10px;border:0;background:transparent;color:var(--ink);cursor:pointer;font:500 14px/1.35 'IBM Plex Sans',sans-serif}
.rev-item.l0{font-weight:600}.rev-item.l1{padding-left:20px}.rev-item.l2{padding-left:32px;font-size:13px}
.rev-item:hover{background:rgba(147,197,253,.14)}.rev-item.on{background:rgba(59,130,246,.22);box-shadow:inset 0 0 0 1px var(--pen)}
.rev-item .n{flex:none;min-width:24px;text-align:center;font:600 12px 'IBM Plex Mono',monospace;color:var(--muted)}
.rev-item .t{flex:1;min-width:0;overflow-wrap:anywhere}.rev-item .p{flex:none;font:500 11px 'IBM Plex Mono',monospace;color:var(--muted)}
.rev-item .ck{flex:none;width:18px;height:18px;border-radius:6px;border:1.5px solid var(--muted);display:grid;place-items:center;font-size:12px;color:transparent}
.rev-item.done .ck{background:var(--ok);border-color:var(--ok);color:#00150a}.rev-item.done .t{opacity:.75}
.rev-grp{font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:14px 6px 4px}
.rev-view{min-width:0}
.rev-bar{position:sticky;top:98px;z-index:20;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:14px;background:var(--card);margin-bottom:12px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.rev-bar h2{flex:1 1 100%;order:-1;margin:0 0 2px;font-size:16px;line-height:1.3}.rev-bar h2 small{display:block;font:500 12px 'IBM Plex Mono',monospace;color:var(--muted)}
.rev-bar button{padding:6px 10px;border-radius:9px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;font:600 13px 'IBM Plex Sans',sans-serif}
.rev-bar button:hover{border-color:var(--pen)}.rev-bar button.on{background:var(--ok);border-color:var(--ok);color:#00150a}.rev-bar button:disabled{opacity:.4;cursor:default}
.rev-bar .go{background:var(--pen);border-color:var(--pen);color:var(--pen-ink)}
.rev-pages{width:100%;max-width:860px;margin:0 auto;display:grid;gap:0}
.rev-seg{background:#fff;position:relative;box-shadow:0 0 0 1px rgba(59,130,246,.25)}.rev-seg:first-child{border-radius:12px 12px 0 0}.rev-seg:last-child{border-radius:0 0 12px 12px}.rev-seg:only-child{border-radius:12px}
.rev-seg canvas{display:block;width:100%;height:100%}.rev-seg.wait::after{content:"Loading\\2026";position:absolute;inset:0;display:grid;place-items:center;color:#667;font:500 13px 'IBM Plex Sans',sans-serif}
.rev-pages.inv .rev-seg canvas{filter:invert(.92) hue-rotate(180deg)}.rev-pages.inv .rev-seg{background:#0e1117}
:root.dark .rev-bar,:root.dark .rev-list{background:rgba(8,13,28,.98)}.rev-bar,.rev-list{-webkit-backdrop-filter:none;backdrop-filter:none}
.rev-foot{display:flex;justify-content:space-between;gap:10px;margin:14px auto 40px;max-width:860px}
.rev-exit{padding:9px 14px;border-radius:12px;border:1px solid var(--pen);background:var(--pen);color:var(--pen-ink);cursor:pointer;font:600 13.5px 'IBM Plex Sans',sans-serif}
.rev-exit small{font:500 11px 'IBM Plex Mono',monospace;opacity:.75;margin-left:6px}
.rev-focusbtn{padding:9px 16px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;font:600 13.5px 'IBM Plex Sans',sans-serif}.rev-focusbtn:hover{border-color:var(--pen)}
.rev-drop{outline:2px dashed var(--pen);outline-offset:-6px}
html.rev-lock,html.rev-lock body{overflow:hidden!important}
#revision.rev-focus{position:fixed;inset:0;z-index:150;display:flex;flex-direction:column;width:auto;max-width:none;margin:0;padding:0;overflow:hidden;transform:none;animation:none;background:var(--paper,#000)}
#revision.rev-focus.hide{display:none}
#revision.rev-focus .eyebrow,#revision.rev-focus .library-top,#revision.rev-focus .rev-note[hidden]{display:none}
#revision.rev-focus .rev-note{margin:8px 14px 0}
#revision.rev-focus .rev-chips{flex:none;flex-wrap:nowrap;overflow-x:auto;margin:0;padding:10px 14px;border-bottom:1px solid var(--line);scrollbar-width:thin}
#revision.rev-focus .rev-chip,#revision.rev-focus .rev-add,#revision.rev-focus .rev-exit{flex:none;white-space:nowrap}
#revision.rev-focus #rev-body{flex:1;min-height:0;overflow:auto}
#revision.rev-focus .rev-empty{margin:24px}
#revision.rev-focus .rev-app{height:100%;gap:0;align-items:stretch;grid-template-columns:minmax(250px,320px) minmax(0,1fr)}
#revision.rev-focus .rev-list{position:static;max-height:none;height:100%;border-radius:0;border-width:0 1px 0 0;overflow:auto}
#revision.rev-focus .rev-view{display:flex;flex-direction:column;height:100%;min-height:0}
#revision.rev-focus .rev-bar{position:static;flex:none;margin:0;border-radius:0;border-width:0 0 1px 0;box-shadow:none}
#revision.rev-focus .rev-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 22px 10px;outline:none;scroll-behavior:smooth}
#revision.rev-focus .rev-pages{max-width:1000px}#revision.rev-focus .rev-foot{max-width:1000px;margin:14px auto 30px}
@media(max-width:900px){#revision.rev-focus .rev-app{grid-template-columns:1fr;grid-template-rows:minmax(0,34%) minmax(0,1fr)}#revision.rev-focus .rev-list{border-width:0 0 1px 0}#revision.rev-focus .rev-scroll{padding:12px}}`;
    document.head.appendChild(st);

    var nav = document.querySelector('.sidebar .nav'), lb = $('nav-library');
    var b = document.createElement('button'); b.id = 'nav-revision'; b.textContent = 'Revision';
    if (lb && lb.parentNode) lb.parentNode.insertBefore(b, lb.nextSibling); else if (nav) nav.appendChild(b);
    b.onclick = function () { window.show('revision'); };

    $('rev-file').onchange = function () { var f = Array.prototype.slice.call(this.files); this.value = ''; if (f.length) addFiles(f); };
    $('rev-file1').onchange = function () { var f = Array.prototype.slice.call(this.files); this.value = ''; if (f.length) addFiles(f, this._sid); };

    sec.addEventListener('click', onClick);
    sec.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'rev-doc') { switchDoc(t.value); render(true); }
      else if (t.id === 'rev-mv' && t.value) moveDoc(t.value);
    });
    sec.addEventListener('input', function (e) { if (e.target.id === 'rev-q') { q = e.target.value; var p = e.target.selectionStart; drawList(); var n = $('rev-q'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } } });
    sec.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); sec.classList.add('rev-drop'); } });
    sec.addEventListener('dragleave', function (e) { if (e.target === sec) sec.classList.remove('rev-drop'); });
    sec.addEventListener('drop', function (e) {
      sec.classList.remove('rev-drop'); if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault();
      addFiles(Array.prototype.slice.call(e.dataTransfer.files));
    });
    document.addEventListener('fullscreenchange', function () { if (focus && !document.fullscreenElement) exitFocus(true); });
    document.addEventListener('keydown', function (e) {
      if (focus && e.key === 'Escape') { e.preventDefault(); exitFocus(); return; }
      if (sec.classList.contains('hide') || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && curDoc()) { focus ? exitFocus() : enterFocus(); return; }
      if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
    });
    var rt = 0; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!sec.classList.contains('hide')) layout(); }, 200); });
  }

  function showNote() { var n = $('rev-note'); if (!n) return; n.hidden = !note; n.textContent = note; }

  function renderChips() {
    $('rev-chips').innerHTML = (focus ? '<button type="button" class="rev-exit" data-act="unfocus" title="Leave full screen (Esc)">\u2715 Exit<small>Esc</small></button>' : '') +
      ORDER.map(function (sid) {
        var st = stats(sid), has = docsOf(sid).length;
        return '<button type="button" class="rev-chip ' + (sid === S.sub ? 'on' : '') + '" data-sub="' + sid + '"><span class="dot ' + (has ? 'ok' : '') + '"></span>' + esc(NAMES[sid][1]) + '<small>' + (has ? st[0] + '/' + st[1] : 'add PDF') + '</small></button>';
      }).join('') +
      '<button type="button" class="rev-add" data-act="addmany">+ Add PDFs</button>' +
      (focus ? '' : '<button type="button" class="rev-focusbtn" data-act="focus" title="Read full screen with no distractions (F)">\u26f6 Focus</button>');
  }

  function drawList() {
    var el = $('rev-list'), d = curDoc(); if (!el || !d || !d.topics) return;
    var T = d.topics, qq = q.trim().toLowerCase(), m = DONE[d.id] || {}, dn = doneCount(d), t = T.length, ds = docsOf(S.sub);
    var html = '<div class="rev-doc"><select id="rev-doc" title="Choose a PDF">' + ds.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === d.id ? ' selected' : '') + '>' + esc(x.name.replace(/\.pdf$/i, '')) + '</option>'; }).join('') + '</select>' +
      '<div class="rev-docrow"><select id="rev-mv" title="Wrong subject? Move this PDF"><option value="">Move to\u2026</option>' + ORDER.filter(function (s) { return s !== S.sub; }).map(function (s) { return '<option value="' + s + '">' + esc(NAMES[s][1]) + '</option>'; }).join('') + '</select><button type="button" data-act="rescan" title="Read this PDF again to rebuild its topics (clears its ticks)">Re-scan</button><button type="button" data-act="rmdoc" title="Remove this PDF from this device">Remove</button></div>' +
      '<div class="rev-src">' + t + ' topics \u00b7 ' + esc(SRC[d.src] || '') + '</div></div>';
    html += '<input id="rev-q" placeholder="Search topics\u2026" value="' + esc(q) + '" autocomplete="off">';
    html += '<div class="rev-prog"><span>' + dn + ' / ' + t + ' revised</span><i><b style="width:' + Math.round(100 * dn / t) + '%"></b></i></div>';
    var shown = 0, grp = groupsOf(d), lastG = null;
    T.forEach(function (s, i) {
      var gname = grp ? grp[i] : '';
      if (qq && (s.t + ' ' + gname).toLowerCase().indexOf(qq) < 0) return; shown++;
      if (gname && gname !== lastG) { html += '<div class="rev-grp">' + esc(gname) + '</div>'; lastG = gname; }
      html += '<button type="button" class="rev-item l' + Math.max(0, Math.min(2, s.l || 0)) + ' ' + (i === S.sheet ? 'on ' : '') + (m[i] ? 'done' : '') + '" data-i="' + i + '"><span class="n">' + (s.n != null ? s.n : '\u00b7') + '</span><span class="t">' + esc(s.t) + '</span><span class="p">p.' + s.p + '</span><span class="ck" data-ck="' + i + '" title="Mark as revised">\u2713</span></button>';
    });
    if (!shown) html += '<p style="color:var(--muted);padding:8px">No topic matches.</p>';
    el.innerHTML = html;
    var on = el.querySelector('.rev-item.on'); if (on && !qq) { var r = on.offsetTop - el.clientHeight / 3; if (Math.abs(el.scrollTop - r) > el.clientHeight) el.scrollTop = r; }
  }

  function render(full) {
    renderChips(); showNote();
    var body = $('rev-body'), d = curDoc();
    if (!d) {
      var nm = NAMES[S.sub][0];
      body.innerHTML = '<div class="rev-empty"><h3>No ' + esc(nm) + ' PDF yet</h3>' +
        '<p>Add any revision PDF for ' + esc(nm) + ' \u2014 your own notes, a booklet, a chapter. It is read once to find its topics and build a checklist, and is saved in this browser on this device only. You can also drag PDFs onto this page.</p>' +
        '<button type="button" class="rev-btn" data-act="addone">Choose ' + esc(NAMES[S.sub][1]) + ' PDFs</button> &nbsp; <button type="button" class="rev-btn ghost" data-act="addmany">Add PDFs for any subject</button></div>';
      return;
    }
    if (!d.topics) {
      body.innerHTML = '<div class="rev-empty"><h3>Preparing topics\u2026</h3><p>Reading ' + esc(d.name) + ' once to build its topic list and checklist.</p></div>';
      upgrade(); return;
    }
    S.sheet = Math.max(0, Math.min(d.topics.length - 1, S.sheet || 0));
    if (full || !$('rev-list')) {
      body.innerHTML = '<div class="rev-app"><div class="rev-list" id="rev-list"></div><div class="rev-view"><div class="rev-bar" id="rev-bar"></div><div class="rev-scroll" id="rev-scroll" tabindex="-1"><div class="rev-pages" id="rev-pages"></div><div class="rev-foot" id="rev-foot"></div></div></div></div>';
    }
    drawList(); drawBar(); view();
  }

  function drawBar() {
    var d = curDoc(); if (!d || !d.topics) return;
    var T = d.topics, s = T[S.sheet], dn = (DONE[d.id] || {})[S.sheet];
    $('rev-bar').innerHTML =
      '<button type="button" data-act="prev" ' + (S.sheet === 0 ? 'disabled' : '') + ' title="Previous topic (\u2190)">\u2039 Prev</button>' +
      '<h2>' + (s.n != null ? s.n + ' \u00b7 ' : '') + esc(s.t) + '<small>' + esc(NAMES[S.sub][0]) + ' \u00b7 ' + esc(d.name.replace(/\.pdf$/i, '')) + ' \u00b7 ' + range(d, S.sheet) + '</small></h2>' +
      '<button type="button" data-act="inv" class="' + (S.invert ? 'on' : '') + '" title="Night reading">\u263e</button>' +
      '<button type="button" data-act="done" class="' + (dn ? 'on' : '') + '">' + (dn ? '\u2713 Revised' : 'Mark revised') + '</button>' +
      '<button type="button" data-act="prac" class="go" title="Build a practice set for ' + esc(NAMES[S.sub][0]) + '">Practise \u2192</button>' +
      '<button type="button" data-act="next" ' + (S.sheet >= T.length - 1 ? 'disabled' : '') + ' title="Next topic (\u2192)">Next \u203a</button>';
    $('rev-foot').innerHTML = '<button type="button" class="rev-btn ghost" data-act="prev" ' + (S.sheet === 0 ? 'disabled' : '') + '>\u2039 Previous topic</button>' +
      '<button type="button" class="rev-btn" data-act="donenext">' + (S.sheet >= T.length - 1 ? 'Mark revised' : 'Mark revised &amp; next \u203a') + '</button>';
  }

  /* ------------------------------------------------------------ one topic = slices of the PDF pages, fitted to the width */
  function layout() {
    var box = $('rev-pages'); if (!box) return;
    box.querySelectorAll('.rev-seg').forEach(function (d) { if (!d.__w || Math.abs(d.clientWidth / d.__w - 1) > .12) d.__done = 0; });
    watch();
  }
  function view() {
    var box = $('rev-pages'), d = curDoc(); if (!box || !d || !d.topics) return; var my = ++token;
    box.className = 'rev-pages' + (S.invert ? ' inv' : '');
    box.innerHTML = segs(d, S.sheet).map(function (g) { return '<div class="rev-seg wait" data-p="' + g.p + '" data-y0="' + g.y0 + '" data-y1="' + g.y1 + '" style="aspect-ratio:' + g.w + '/' + (g.y1 - g.y0) + '"><canvas></canvas></div>'; }).join('');
    watch(my); saveS();
  }
  function watch(my) {
    my = my || token;
    if (io) io.disconnect();
    io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && !e.target.__done) { e.target.__done = 1; paint(e.target, my); } }); }, { root: focus ? $('rev-scroll') : null, rootMargin: '1400px 0px' });
    document.querySelectorAll('#rev-pages .rev-seg').forEach(function (d) { io.observe(d); });
  }
  async function paint(div, my) {
    try {
      var doc = await openDoc(S.did); if (!doc || my !== token) return;
      var pg = await doc.getPage(+div.dataset.p); if (my !== token) return;
      var y0 = +div.dataset.y0, y1 = +div.dataset.y1, w = pg.view[2] - pg.view[0], css = div.clientWidth || 800, dpr = Math.min(2.5, window.devicePixelRatio || 1);
      var k = (css * dpr) / w, cv = div.querySelector('canvas');
      cv.width = Math.round(w * k); cv.height = Math.round((y1 - y0) * k);
      var vp = pg.getViewport({ scale: k, offsetY: -y0 * k });
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
      div.__w = css; if (my === token) div.classList.remove('wait');
    } catch (e) { div.classList.remove('wait'); div.__done = 0; console.warn('[gz-revision]', e); }
  }

  /* ------------------------------------------------------------ actions */
  function pick(i) {
    var d = curDoc(); if (!d) return;
    S.sheet = Math.max(0, Math.min(d.topics.length - 1, i)); S.pos[d.id] = S.sheet; saveS();
    drawList(); drawBar(); view();
    var sc = $('rev-scroll'); if (focus && sc) { sc.scrollTo({ top: 0 }); try { sc.focus({ preventScroll: true }); } catch (x) {} return; }
    var bar = $('rev-bar'); if (bar) window.scrollTo({ top: Math.max(0, bar.parentNode.getBoundingClientRect().top + scrollY - 70), behavior: 'smooth' });
  }
  function go(dl) { if (curDoc()) pick(S.sheet + dl); }
  function toggleDone(i, v) { var d = curDoc(); if (!d) return; var m = DONE[d.id] || (DONE[d.id] = {}); m[i] = v === undefined ? !m[i] : v; jset('gz-rev-done-v2', DONE); renderChips(); drawList(); drawBar(); }
  function practise() {
    if (focus) exitFocus();
    try {
      selected = [S.sub]; selectedTopics = [];
      if (typeof renderSubjects === 'function') renderSubjects();
      if (typeof renderTopics === 'function') renderTopics();
    } catch (e) {}
    window.show('home');
  }

  /* focus mode: the whole screen is the booklet */
  function enterFocus() {
    if (focus || !sec) return;
    focus = true; wasParent = sec.parentNode; wasNext = sec.nextSibling;
    document.body.appendChild(sec);
    sec.classList.add('rev-focus'); document.documentElement.classList.add('rev-lock');
    try { var r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    renderChips(); layout();
    var sc = $('rev-scroll'); if (sc) try { sc.focus({ preventScroll: true }); } catch (e) {}
  }
  function exitFocus(fromBrowser) {
    if (!focus) return;
    focus = false;
    sec.classList.remove('rev-focus'); document.documentElement.classList.remove('rev-lock');
    if (wasParent) wasParent.insertBefore(sec, wasNext && wasNext.parentNode === wasParent ? wasNext : null);
    if (!fromBrowser && document.fullscreenElement) { try { document.exitFullscreen().catch(function () {}); } catch (e) {} }
    renderChips(); layout();
  }

  function onClick(e) {
    var t = e.target, c;
    if ((c = t.closest('[data-ck]'))) { e.stopPropagation(); toggleDone(+c.dataset.ck); return; }
    if ((c = t.closest('.rev-item'))) { pick(+c.dataset.i); return; }
    if ((c = t.closest('[data-sub]'))) {
      S.sub = c.dataset.sub; S.did = ''; q = ''; note = ''; var d = curDoc(); S.sheet = d ? (S.pos[d.id] || 0) : 0; saveS(); render(true); return;
    }
    if (!(c = t.closest('[data-act]'))) return;
    var a = c.dataset.act;
    if (a === 'addmany') $('rev-file').click();
    else if (a === 'addone') { var f1 = $('rev-file1'); f1._sid = S.sub; f1.click(); }
    else if (a === 'prev') go(-1); else if (a === 'next') go(1);
    else if (a === 'inv') { S.invert = !S.invert; saveS(); $('rev-pages').classList.toggle('inv', S.invert); drawBar(); }
    else if (a === 'done') toggleDone(S.sheet);
    else if (a === 'donenext') { var dd = curDoc(); toggleDone(S.sheet, true); if (dd && S.sheet < dd.topics.length - 1) go(1); }
    else if (a === 'prac') practise();
    else if (a === 'rmdoc') removeDoc();
    else if (a === 'rescan') { var rd = curDoc(); if (rd && confirm('Read "' + rd.name + '" again and rebuild its topics? Its ticks will be cleared.')) { rd.topics = null; delete DONE[rd.id]; jset('gz-rev-done-v2', DONE); S.sheet = 0; render(true); } }
    else if (a === 'focus') enterFocus(); else if (a === 'unfocus') exitFocus();
  }

  /* ------------------------------------------------------------ wire into the app */
  function wireShow() {
    if (typeof window.show !== 'function' || window.show.gzRev) return false;
    var o = window.show;
    window.show = function (page) {
      var r = o.apply(this, arguments);
      if (focus && page !== 'revision') exitFocus();
      if (sec) sec.classList.toggle('hide', page !== 'revision');
      if (page === 'revision') { var cr = $('crumb'); if (cr) cr.textContent = 'Revision'; render(true); }
      return r;
    };
    window.show.gzRev = 1;
    return true;
  }
  async function init() {
    build();
    try {
      var ks = await dbKeys();
      for (var i = 0; i < ks.length; i++) { var r = await dbGet(ks[i]); if (r && r.blob) DOCS.push(metaOf(r, ks[i])); }
    } catch (e) {}
    DOCS.forEach(function (d) { if (d.av !== AV) { d.topics = null; delete DONE[d.id]; } }); jset('gz-rev-done-v2', DONE);
    if (!NAMES[S.sub]) S.sub = 'ai';
    if (!docsOf(S.sub).length) { var f = ORDER.filter(function (s) { return docsOf(s).length; })[0]; if (f) S.sub = f; }
    wireShow(); addEventListener('load', wireShow);
    renderChips();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();