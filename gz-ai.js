/* Gate Zone AI tutor: your own API keys, rotated round robin. Replaces the old Puter / free-pool / Worker system.
   Keep ONE line in practice.html (already there):  <script src="gz-ai.js"></script>   (load it after the main script)

   How it works
   - Profile > "AI tutor" card: paste one API key per line (Google Gemini "AQ." or "AIza", Groq "gsk_...", OpenRouter "sk-or-...").
     Keys are stored ONLY on this device (localStorage). They are never put in your account or database,
     and are sent only to the provider they belong to.
   - For every key the site asks the provider which models it can use (so new model names are picked up automatically).
     Free limits are counted per model, so every (key x model) pair is a separate "route" with its own quota.
   - Every hint / explanation / chat message goes to the NEXT route in the list (round robin, neighbours use different
     keys and models). A route that hits a limit rests until its limit resets (per-minute: seconds, per-day: until the
     reset), and the next route answers. If a key is rejected it is skipped until you fix it.
   - Pictures are only sent to routes that can read images.
   Console: aiPoolStatus() shows every route and how long it is resting. */
(function () {
  if (window.__gzAI2) return; window.__gzAI2 = 1;

  var LS = { keys: 'gz-ai-keys-v1', cool: 'gz-ai-cool-v2', ptr: 'gz-ai-ptr-v2', models: 'gz-ai-models-v1', use: 'gz-ai-use-v1' };
  var G = 'https://generativelanguage.googleapis.com/v1beta';
  var PROV = { gemini: 'Google Gemini', groq: 'Groq', openrouter: 'OpenRouter' };
  var NOKEY = 'No AI key added yet. Open Profile, find the "AI tutor" card and paste your free API key to use hints, explanations and the chat.';
  var MODEL_TTL = 12 * 36e5;

  var jget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var jset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---------------------------------------------------------------- keys */
  function detect(k) {
    if (/^gsk_[0-9A-Za-z]{20,}$/.test(k)) return 'groq';
    if (/^sk-or-[0-9A-Za-z_\-]{10,}$/.test(k)) return 'openrouter';
    /* Google: old keys start AIza, the new AI Studio keys start AQ. ; any other long key is tried as Google and checked online */
    if (/^(AIza[0-9A-Za-z_\-]{20,}|AQ\.[0-9A-Za-z_.\-]{20,}|[0-9A-Za-z_.\-]{30,})$/.test(k)) return 'gemini';
    return '';
  }
  var getKeys = function () { return (jget(LS.keys, []) || []).filter(function (k) { return typeof k === 'string' && detect(k); }); };
  var kid = function (k) { return detect(k) + ':' + k.slice(-6); };
  var mask = function (k) { return k.slice(0, 5) + '\u2026' + k.slice(-4); };

  /* ---------------------------------------------------------------- http */
  async function req(url, opt, ms) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 60000);
    try {
      opt = opt || {}; opt.signal = ctl.signal;
      var r = await fetch(url, opt), text = await r.text();
      return { status: r.status, ok: r.ok, text: text, h: r.headers };
    } catch (e) { return { status: 0, ok: false, text: String((e && e.message) || e), h: null }; }
    finally { clearTimeout(t); }
  }
  function errMsg(r) {
    try { var j = JSON.parse(r.text), m = (j.error && (j.error.message || j.error)) || j.message; if (m) return String(m).slice(0, 160); } catch (e) {}
    return (r.status ? 'HTTP ' + r.status : 'No answer') + (r.text && r.status === 0 ? ' (' + r.text.slice(0, 80) + ')' : '');
  }

  /* ---------------------------------------------------------------- model discovery (per key, cached) */
  var FALL = {
    gemini: [{ id: 'gemini-3.5-flash-lite', v: 1 }, { id: 'gemini-3.1-flash-lite', v: 1 }, { id: 'gemini-2.5-flash-lite', v: 1 }, { id: 'gemini-3.5-flash', v: 1 }],
    groq: [{ id: 'meta-llama/llama-4-scout-17b-16e-instruct', v: 1 }, { id: 'llama-3.1-8b-instant', v: 0 }, { id: 'llama-3.3-70b-versatile', v: 0 }],
    openrouter: []
  };
  function verOf(n) { var m = /gemini-(\d+(?:\.\d+)?)/.exec(n); return m ? parseFloat(m[1]) : 0; }
  async function discover(prov, key) {
    var r, list = [];
    if (prov === 'gemini') {
      r = await req(G + '/models?pageSize=200', { headers: { 'x-goog-api-key': key } }, 25000);
      if (r.status === 400 || r.status === 401 || r.status === 403) return { bad: true, msg: errMsg(r) };
      if (!r.ok) return { err: true, msg: 'Could not list models (' + errMsg(r) + '). Using the default list.', models: FALL.gemini };
      try {
        var all = (JSON.parse(r.text).models || []).filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') > -1; })
          .map(function (m) { return String(m.name).replace(/^models\//, ''); })
          .filter(function (n) { return /^gemini-/.test(n) && /flash/.test(n) && !/image|tts|live|audio|embed|robotics|computer|native|thinking|exp|learnlm|latest|omni|customtools/.test(n); });
        var stable = all.filter(function (n) { return !/preview/.test(n); });
        var use = stable.length >= 2 ? stable : all;
        use.sort(function (a, b) { var la = /lite/.test(a) ? 1 : 0, lb = /lite/.test(b) ? 1 : 0; return lb - la || verOf(b) - verOf(a); });
        list = use.slice(0, 6).map(function (n) { return { id: n, v: 1 }; });
      } catch (e) {}
    } else if (prov === 'groq') {
      r = await req('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } }, 25000);
      if (r.status === 401 || r.status === 403) return { bad: true, msg: errMsg(r) };
      if (!r.ok) return { err: true, msg: 'Could not list models (' + errMsg(r) + '). Using the default list.', models: FALL.groq };
      try {
        list = (JSON.parse(r.text).data || []).filter(function (m) { return m.active !== false && !/whisper|guard|tts|playai|orpheus|compound|safeguard|embed/.test(m.id); })
          .map(function (m) { return { id: m.id, v: /llama-4|vision|scout|maverick/.test(m.id) ? 1 : 0 }; })
          .sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
      } catch (e) {}
    } else if (prov === 'openrouter') {
      r = await req('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + key } }, 20000);
      if (r.status === 401 || r.status === 403) return { bad: true, msg: errMsg(r) };
      r = await req('https://openrouter.ai/api/v1/models', {}, 25000);
      if (!r.ok) return { err: true, msg: 'Could not list models (' + errMsg(r) + ').', models: FALL.openrouter };
      try {
        list = (JSON.parse(r.text).data || []).filter(function (m) { return /:free$/.test(m.id); })
          .map(function (m) { return { id: m.id, v: ((m.architecture && m.architecture.input_modalities) || []).indexOf('image') > -1 ? 1 : 0 }; })
          .sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
      } catch (e) {}
    }
    if (!list.length) return { err: true, msg: 'No usable model was listed for this key.', models: FALL[prov] || [] };
    return { models: list };
  }
  async function modelsFor(key) {
    var prov = detect(key), c = jget(LS.models, {}), id = kid(key), e = c[id];
    if (e && Date.now() - e.t < MODEL_TTL && e.m && e.m.length) return e.m;
    var d = await discover(prov, key), m = d.models || FALL[prov] || [];
    if (!d.bad && m.length) { c[id] = { t: Date.now(), m: m }; jset(LS.models, c); }
    return d.bad ? [] : m;
  }

  /* ---------------------------------------------------------------- routes, cool-downs, round robin */
  var cool = jget(LS.cool, {}), ptr = +localStorage.getItem(LS.ptr) || 0;
  var saveState = function () { jset(LS.cool, cool); try { localStorage.setItem(LS.ptr, String(ptr)); } catch (e) {} };
  var until = function (id) { return cool[id] || 0; };

  async function routes(vision) {
    var per = [];
    for (var ks = getKeys(), i = 0; i < ks.length; i++) {
      var k = ks[i], ms = await modelsFor(k);
      per.push(ms.map(function (m) { return { id: kid(k) + '|' + m.id, kid: kid(k), prov: detect(k), key: k, model: m.id, v: !!m.v }; }));
    }
    var out = [], more = true;                                     /* interleave: neighbours use different keys */
    for (var j = 0; more; j++) { more = false; per.forEach(function (a) { if (a[j]) { out.push(a[j]); more = true; } }); }
    return vision ? out.filter(function (r) { return r.v; }) : out;
  }
  async function order(vision) {
    var pool = await routes(vision);
    if (!pool.length) return { list: [], all: 0, wait: 0 };
    var s = ptr++ % pool.length, now = Date.now(); saveState();
    var rot = pool.slice(s).concat(pool.slice(0, s));
    var ready = rot.filter(function (r) { return until(r.id) <= now && until('key:' + r.kid) <= now; });
    var wait = ready.length ? 0 : Math.min.apply(null, rot.map(function (r) { return Math.max(until(r.id), until('key:' + r.kid)) - now; }));
    return { list: ready.slice(0, 8), all: pool.length, wait: wait };
  }
  function pacificMidnightMs() {
    try {
      var s = new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles', hour12: false }), m = /(\d+):(\d+):(\d+)/.exec(s);
      return ((24 - (+m[1] % 24)) * 3600 - (+m[2]) * 60 - (+m[3])) * 1000 + 60e3;
    } catch (e) { return 6 * 3600e3; }
  }
  function waitOf(tx, h) {
    var ra = h && h.get && +h.get('retry-after'); if (ra > 0) return ra * 1000;
    var m = /retryDelay"?\s*:\s*"?(\d+(?:\.\d+)?)s/.exec(tx); if (m) return parseFloat(m[1]) * 1000;
    m = /try again in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i.exec(tx);
    if (m && (m[1] || m[2] || m[3])) return ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (parseFloat(m[3]) || 0)) * 1000;
    return 0;
  }
  function rest(r, e) {
    var st = e && e.status, tx = String((e && e.text) || ''), now = Date.now(), ms;
    if (st === 401 || st === 403 || /API_KEY_INVALID|API key not valid|invalid api key/i.test(tx)) { cool['key:' + r.kid] = now + 6 * 3600e3; saveState(); return; }
    if (st === 404) ms = 6 * 3600e3;
    else if (st === 402) ms = 6 * 3600e3;
    else if (st === 429) {
      var daily = /PerDay|per day|requests per day|tokens per day|\bRPD\b|\bTPD\b/i.test(tx), w = waitOf(tx, e && e.h);
      ms = daily ? (r.prov === 'gemini' ? pacificMidnightMs() : Math.max(w, 3600e3)) : Math.min(Math.max(w, 20e3), 10 * 60e3);
    } else if (st === 400) ms = 5 * 60e3;
    else ms = 30e3;
    cool[r.id] = now + ms; saveState();
  }

  /* ---------------------------------------------------------------- one request to one route */
  function toDataUrl(file) {
    return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(String(f.result)); }; f.onerror = no; f.readAsDataURL(file); });
  }
  async function ask(r, prompt, url) {
    var res, d;
    if (r.prov === 'gemini') {
      var parts = [{ text: prompt }];
      if (url) parts.push({ inline_data: { mime_type: url.slice(5, url.indexOf(';')), data: url.split(',')[1] } });
      res = await req(G + '/models/' + r.model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': r.key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.4, maxOutputTokens: 8192 } }) }, 90000);
      if (!res.ok) throw { status: res.status, text: res.text, h: res.h };
      d = JSON.parse(res.text);
      var cand = d.candidates && d.candidates[0];
      var text = ((cand && cand.content && cand.content.parts) || []).filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('').trim();
      if (!text) throw { status: 0, text: 'empty answer (' + ((cand && cand.finishReason) || (d.promptFeedback && d.promptFeedback.blockReason) || 'no text') + ')' };
      return text;
    }
    var base = r.prov === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
    var content = url ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: url } }] : prompt;
    res = await req(base, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.key },
      body: JSON.stringify({ model: r.model, messages: [{ role: 'user', content: content }], max_tokens: 4096, temperature: 0.4 }) }, 90000);
    if (!res.ok) throw { status: res.status, text: res.text, h: res.h };
    d = JSON.parse(res.text);
    var c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    var out = String(Array.isArray(c) ? c.map(function (x) { return x.text || ''; }).join('') : c || '').trim();
    if (!out) throw { status: 0, text: 'empty answer' };
    return out;
  }

  function used(id) {
    var u = jget(LS.use, {}), today = new Date().toDateString();
    if (u.d !== today) u = { d: today, n: {} };
    if (id) { u.n[id] = (u.n[id] || 0) + 1; jset(LS.use, u); }
    return u;
  }

  var gzCall = window.aiCall = async function (prompt, file, onPart) {
    var url = null;
    if (file) { try { url = await toDataUrl(file); } catch (e) {} }
    if (!getKeys().length) throw new Error(NOKEY);
    var o = await order(!!url);
    if (!o.all) throw new Error(url ? 'None of your keys has a model that can read pictures. Add a Google Gemini key in Profile (AI tutor).' : 'None of your keys has a usable model. Check them in Profile (AI tutor).');
    if (!o.list.length) throw new Error('Every AI route has hit its limit for now. Add another key in Profile (AI tutor), or try again in ' + (o.wait > 90e3 ? Math.ceil(o.wait / 60e3) + ' minutes' : 'a minute') + '.');
    var last = '';
    for (var i = 0; i < o.list.length; i++) {
      var r = o.list[i];
      try {
        var out = await ask(r, prompt, url);
        if (cool[r.id]) { delete cool[r.id]; saveState(); }
        used(r.id);
        if (typeof onPart === 'function') onPart(out);
        return out;
      } catch (e) { last = String((e && e.text) || (e && e.message) || ''); rest(r, e); }
    }
    throw new Error('The AI routes did not answer this time (' + (last.slice(0, 120) || 'no reply') + '). Please try again.');
  };
  addEventListener('load', function () { window.aiCall = gzCall; });   /* in case the page script ran after this file */

  window.aiPoolStatus = async function () {
    var rs = await routes(false), now = Date.now(), u = used();
    console.table(rs.map(function (r) {
      return { key: mask(r.key), provider: r.prov, model: r.model, vision: r.v, used_today: u.n[r.id] || 0,
        resting_seconds: Math.max(0, Math.round((Math.max(until(r.id), until('key:' + r.kid)) - now) / 1000)) };
    }));
  };

  /* the old page code only checks that a "puter" object exists and is signed in; this stub keeps those checks quiet.
     No Puter script is loaded and nothing is sent to Puter. */
  var STUB = { auth: { isSignedIn: function () { return true; }, signIn: function () { return Promise.resolve(); } },
    ai: { listModels: function () { return Promise.resolve([]); }, chat: function () { return Promise.reject(new Error('Puter removed')); } } };
  try { Object.defineProperty(window, 'puter', { get: function () { return STUB; }, set: function () {}, configurable: true }); }
  catch (e) { window.puter = STUB; }

  /* ---------------------------------------------------------------- Profile card */
  var draft = null, shown = [], busy = false;
  function initUI() {
    var st = document.createElement('style');
    st.textContent =
      '.gzai{margin-top:22px !important}.gzai h3{margin:0 0 6px}.gzai p{margin:0 0 12px;color:var(--muted);font-size:14px;line-height:1.55}' +
      '.gzai .gzai-stat{color:var(--ink);font-weight:600;margin-bottom:10px}' +
      '.gzai textarea{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;padding:11px 12px;border-radius:12px;border:1px solid rgba(59,130,246,.35);background:rgba(255,255,255,.05);color:inherit;font:500 13.5px/1.6 "IBM Plex Mono",monospace;-webkit-text-security:disc;text-security:disc}' +
      '.gzai textarea.gzai-show{-webkit-text-security:none;text-security:none}' +
      '.gzai .gzai-row{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 4px}' +
      '.gzai .gzai-row button{padding:10px 16px;border-radius:12px;cursor:pointer;font:600 14px "IBM Plex Sans",sans-serif;border:1px solid rgba(59,130,246,.4);background:rgba(255,255,255,.05);color:var(--ink)}' +
      '.gzai .gzai-row button.gzai-go{border:0;color:#00040f;background:linear-gradient(135deg,#93c5fd,#2563eb)}' +
      '.gzai .gzai-row button[disabled]{opacity:.5;cursor:wait}' +
      '.gzai ul.gzai-res{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}' +
      '.gzai ul.gzai-res li{padding:10px 12px;border-radius:11px;border:1px solid rgba(59,130,246,.25);font-size:13.5px;line-height:1.5;word-break:break-word}' +
      '.gzai li.ok{border-color:rgba(107,224,160,.45)}.gzai li.bad{border-color:rgba(255,107,107,.5)}' +
      '.gzai li code{font:600 13px "IBM Plex Mono",monospace;color:#93c5fd}.gzai li small{display:block;color:var(--muted);margin-top:2px}' +
      '.gzai details{margin-top:14px;color:var(--muted);font-size:13.5px;line-height:1.6}.gzai details summary{cursor:pointer;color:var(--ink);font-weight:600}' +
      '.gzai details a{color:#93c5fd}';
    document.head.appendChild(st);

    function statText() {
      var ks = getKeys(), c = jget(LS.models, {}), n = 0, now = Date.now();
      ks.forEach(function (k) { var e = c[kid(k)]; if (e && e.m) n += e.m.length; });
      var u = used(), tot = 0; Object.keys(u.n).forEach(function (x) { tot += u.n[x]; });
      var rs = Object.keys(cool).filter(function (x) { return cool[x] > now && x.indexOf('key:') !== 0; }).length;
      if (!ks.length) return 'No key yet \u2014 the AI tutor (hints, explanations, chat) is off.';
      return ks.length + ' key' + (ks.length === 1 ? '' : 's') + (n ? ' \u00b7 ' + n + ' model' + (n === 1 ? '' : 's') + ' in rotation' : '') + ' \u00b7 ' + tot + ' request' + (tot === 1 ? '' : 's') + ' today' + (rs ? ' \u00b7 ' + rs + ' resting' : '');
    }
    function resHTML() {
      return shown.map(function (x) {
        if (x.bad) return '<li class="bad"><code>' + esc(x.k ? mask(x.k) : '') + '</code> \u2717 ' + esc(x.bad) + '</li>';
        var names = x.models.map(function (m) { return m.id.replace(/^models\//, '') + (m.v ? '' : ' (text only)'); }).join(', ');
        return '<li class="ok"><code>' + esc(mask(x.k)) + '</code> \u00b7 ' + esc(PROV[x.p]) + ' \u2713 ' + x.models.length + ' model' + (x.models.length === 1 ? '' : 's') +
          (x.warn ? '<small>' + esc(x.warn) + '</small>' : '') + '<small>' + esc(names) + '</small></li>';
      }).join('');
    }
    function build() {
      var c = document.createElement('div'); c.className = 'pg-card gzai';
      c.innerHTML = '<h3>AI tutor \u00b7 API keys</h3>' +
        '<p>Hints, full explanations and the chat use your own key. Paste one key per line. Add several for more daily capacity: requests are spread round robin over every key and model, and a route that hits its limit rests while the next one answers.</p>' +
        '<div class="gzai-stat" id="gzai-stat"></div>' +
        '<textarea id="gzai-keys" spellcheck="false" autocomplete="off" placeholder="One API key per line (AQ.\u2026  AIza\u2026  gsk_\u2026  sk-or-\u2026)"></textarea>' +
        '<div class="gzai-row"><button type="button" class="gzai-go" id="gzai-save">Save &amp; check keys</button><button type="button" id="gzai-show">Show</button><button type="button" id="gzai-clear">Remove all keys</button></div>' +
        '<ul class="gzai-res" id="gzai-res"></ul>' +
        '<details><summary>Which key should I use?</summary>' +
        '<p style="margin-top:8px">Free keys: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> (best: reads pictures, several Flash-Lite models; new keys start with AQ.), <a href="https://console.groq.com/keys" target="_blank" rel="noopener">Groq</a> (very fast, big daily request allowance, text-heavy), <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">OpenRouter</a> (small free quota).</p>' +
        '<p>Google counts free limits per <b>project</b> and per <b>model</b>, so two keys from the same project add nothing. Create each extra key in a <b>new project</b> (AI Studio \u2192 Create API key \u2192 new project). Free limits change without notice and are sometimes small; for 2,000+ requests a day the dependable way is a Google key with billing switched on (Flash-Lite models cost very little) plus a Groq key as backup.</p>' +
        '<p>Answers are saved per question on this device, so asking for the same hint or explanation again costs nothing. Keys stay on this device only.</p></details>';
      var ta = c.querySelector('#gzai-keys');
      ta.value = draft != null ? draft : getKeys().join('\n');
      ta.oninput = function () { draft = ta.value; };
      c.querySelector('#gzai-stat').textContent = statText();
      c.querySelector('#gzai-res').innerHTML = resHTML();
      c.querySelector('#gzai-show').onclick = function () { ta.classList.toggle('gzai-show'); this.textContent = ta.classList.contains('gzai-show') ? 'Hide' : 'Show'; };
      c.querySelector('#gzai-clear').onclick = function () {
        if (!getKeys().length && !ta.value.trim()) return;
        if (!confirm('Remove all saved AI keys from this device?')) return;
        jset(LS.keys, []); jset(LS.models, {}); cool = {}; saveState(); draft = ''; shown = [];
        ta.value = ''; c.querySelector('#gzai-res').innerHTML = ''; c.querySelector('#gzai-stat').textContent = statText();
      };
      c.querySelector('#gzai-save').onclick = async function () {
        if (busy) return; busy = true;
        var btn = this; btn.disabled = true; btn.textContent = 'Checking\u2026';
        var raw = ta.value.split(/[\s,;]+/).map(function (s) { return s.trim(); }).filter(Boolean).filter(function (s, i, a) { return a.indexOf(s) === i; });
        var keep = [], res = [], cache = jget(LS.models, {});
        for (var i = 0; i < raw.length; i++) {
          var k = raw[i], p = detect(k);
          if (!p) { res.push({ k: k, bad: 'This does not look like an API key. Google keys start with AQ. or AIza, Groq keys with gsk_, OpenRouter keys with sk-or-. Paste only the key, nothing else.' }); continue; }
          var d = await discover(p, k);
          if (d.bad) { res.push({ k: k, p: p, bad: d.msg || 'The provider rejected this key.' }); continue; }
          keep.push(k); cache[kid(k)] = { t: Date.now(), m: d.models };
          res.push({ k: k, p: p, models: d.models, warn: d.err ? d.msg : '' });
        }
        jset(LS.keys, keep); jset(LS.models, cache);
        Object.keys(cool).forEach(function (x) { if (x.indexOf('key:') === 0) delete cool[x]; }); saveState();
        shown = res; draft = keep.join('\n'); ta.value = draft;
        c.querySelector('#gzai-res').innerHTML = res.length ? resHTML() : '<li class="bad">Paste at least one key first.</li>';
        c.querySelector('#gzai-stat').textContent = statText();
        btn.disabled = false; btn.textContent = 'Save & check keys'; busy = false;
      };
      return c;
    }
    function ensure() {
      var body = document.getElementById('progress-body');
      if (!body || !body.children.length || body.querySelector('.gzai') || body.querySelector('.gem-load')) return;
      var card = build(), rst = body.querySelector('.gz-reset');
      if (rst) body.insertBefore(card, rst); else body.appendChild(card);
    }
    var pb = document.getElementById('progress-body');
    if (pb) { new MutationObserver(ensure).observe(pb, { childList: true }); ensure(); }
  }
  function boot() { try { initUI(); } catch (e) { console.warn('[gz-ai] profile card failed', e); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  console.log('[gz-ai] active: your own keys, round robin. Add keys in Profile > AI tutor. Type aiPoolStatus() to see the routes.');
})();
