/* WORDPLAY session runner: one continuous stage, tasks in a queue, in-session spacing.
   Each exercise type has its own set piece; all share the same HUD, feedback and rhythm. */
(function (WP) {
  "use strict";
  const U = WP.UI, X = WP.Ex;
  const R = WP.Session = {};
  const TYPE = {
    intro: { label: "מילה חדשה", color: "var(--intro)" }, listen: { label: "שמיעה", color: "var(--listen)" },
    gap: { label: "השלמת משפט", color: "var(--gap)" }, recall: { label: "שליפה שקטה", color: "var(--recall)" },
    match: { label: "התאמה", color: "var(--match)" }, scene: { label: "סצנה", color: "var(--scene)" },
    pick: { label: "טריוויה", color: "var(--pick)" }, reverse: { label: "איך אומרים?", color: "var(--reverse)" },
    build: { label: "בונה ביטוי", color: "var(--recall)" },
    conv: { label: "השלימי את השיחה", color: "var(--gap)" }, say: { label: "מה היית אומרת?", color: "var(--reverse)" }, lu: { label: "להקשיב ולהבין", color: "var(--listen)" }
  };
  const SHAPES = [
    '<svg viewBox="0 0 20 20"><path d="M10 2l8 8-8 8-8-8z" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 20 20"><path d="M10 2l8.5 15h-17z" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 20 20"><rect x="2.5" y="2.5" width="15" height="15" rx="3" fill="currentColor"/></svg>'
  ];
  let halfDone = false, lastPt = null;
  let Q, pos, prev, cur, answered, combo, best, sinceMatch, matches, seen, res, lockUntil, autoT, onEnd, stageEl, actEl, firstNewShown, startedAt, orb, stats, anyOk;
  const $ = s => stageEl.querySelector(s);
  const item = id => WP.Content.byId[id];
  const st = id => WP.Store.data.items[id];
  const E = () => cur.ex;

  R.start = function (plan, done) {
    onEnd = done; stageEl = document.getElementById("stage"); actEl = document.getElementById("actions"); if (WP.Mem) WP.Mem.sessionBuilds = 0;
    answeredIds = {}; chunks = 0; mode = plan.mode || "short"; R.refill = plan.mode === "free" && WP.Adapt ? (ids => WP.Adapt.refill(WP.Store.data.items, WP.Store.now(), ids)) : null;
    halfDone = false; Q = []; pos = 0; prev = null; combo = 0; best = 0; sinceMatch = 0; matches = 0; seen = []; res = {}; firstNewShown = false; startedAt = Date.now(); anyOk = false;
    stats = { ok: {}, newSeen: 0, reviewGood: 0, matchPerfect: 0, stars: 0, weak: !!plan.weak };
    const rv = plan.reviews.slice(), nw = plan.fresh.slice();
    rv.forEach(id => res[id] = { kind: "review", firstOk: null, partial: false, learned: false, known: false, early: !!(plan.practice && plan.practice.indexOf(id) !== -1) });
    nw.forEach(id => res[id] = { kind: "new", firstOk: null, partial: false, learned: false, known: false });
    while (rv.length || nw.length) {
      if (rv.length) Q.push({ kind: "review", id: rv.shift() });
      if (rv.length && (Q.length % 3 === 1 || !nw.length)) Q.push({ kind: "review", id: rv.shift() });
      if (nw.length) Q.push({ kind: "intro", id: nw.shift() });
    }
    U.quip("start", "h", true, 0);
    if (plan.practice && plan.practice.length) setTimeout(() => U.quip("תרגול חופשי: מחזק בלי לשנות את לוח החזרות.", "h", true), 2900);
    else if (plan.beyond) { stats.beyondShown = true; setTimeout(() => U.quip("מעבר להמלצה של היום. כל מילה חדשה מוסיפה בערך " + (WP.Adapt ? WP.Adapt.costPerNew() : 3) + " חזרות בשבוע הבא.", "k", true), 2900); }
    render();
  };
  R.stop = function () { clearTimeout(autoT); stopOrb(); U.hush(); };
  /* M5.4: stopping at any moment keeps what was played: only words actually shown are graded */
  R.endNow = function () { clearTimeout(autoT); stopOrb(); U.hush(); const sm = R.summary(); if (!Object.keys(sm.res).length) return false; onEnd(sm); return true; };
  const shownRes = () => { const o = {}; seen.forEach(id => { if (res[id] && !(res[id].kind === "review" && res[id].firstOk === null && !answeredIds[id])) o[id] = res[id]; }); return o; };
  R.summary = () => ({ res: shownRes(), steps: pos, best: best, ms: Date.now() - startedAt, stats: stats, chunks: chunks, mode: mode });
  /* M5.4: a different sentence each time, unseen ones first; a sentence never met before counts as a new context */
  function pickExample(it, s) {
    const n = it.examples.length; if (n < 2 || !s || !s.s || s.s === "new") return X.example(it);
    const opts = [...Array(n).keys()].filter(k => k !== s.lx), unseen = opts.filter(k => !((s.xs || 0) & (1 << k)));
    const pool = unseen.length ? unseen : opts, k = pool[Math.floor(Math.random() * pool.length)];
    if (WP.Adapt && WP.Adapt.seeSentence(s, k) && s.lx !== undefined) stats.ctxNew = (stats.ctxNew || 0) + 1;
    s.lx = k; return it.examples[k];
  }
  /* M5.4 free play: when the queue runs out, the app adds the next chunk (reviews at risk, then new words) */
  let chunks = 0, mode = "short", answeredIds = {};
  function addTasks(plan) {
    const rv = plan.reviews.filter(id => !res[id]), nw = plan.fresh.filter(id => !res[id]);
    rv.forEach(id => res[id] = { kind: "review", firstOk: null, partial: false, learned: false, known: false, early: !!(plan.practice && plan.practice.indexOf(id) !== -1) });
    nw.forEach(id => res[id] = { kind: "new", firstOk: null, partial: false, learned: false, known: false });
    while (rv.length || nw.length) {
      if (rv.length) Q.push({ kind: "review", id: rv.shift() });
      if (rv.length && (Q.length % 3 === 1 || !nw.length)) Q.push({ kind: "review", id: rv.shift() });
      if (nw.length) Q.push({ kind: "intro", id: nw.shift() });
    }
  }
  function refill() {
    const pl = R.refill(Object.keys(res)); if (!pl) return false;
    const n0 = Q.length; addTasks(pl); if (Q.length === n0) return false;
    chunks++; halfDone = false;
    if (pl.beyond && !stats.beyondShown) { stats.beyondShown = true; setTimeout(() => U.quip("מעבר להמלצה של היום. כל מילה חדשה מוסיפה בערך " + (WP.Adapt ? WP.Adapt.costPerNew() : 3) + " חזרות בשבוע הבא.", "k", true), 300); }
    return true;
  }

  function insert(task, gap) { Q.splice(Math.min(Q.length, pos + 1 + gap), 0, task); }
  function paint(type, html, act, opts) {
    opts = opts || {};
    stopOrb();
    stageEl.style.setProperty("--type", TYPE[type].color);
    stageEl.className = "stage t-" + type + " enter";
    const kind = cur && cur.id && res[cur.id] ? (res[cur.id].kind === "new" ? "חדשה" : "חזרה") : "";
    const ch = cur && cur.id ? WP.Content.chapters().find(c => c.id === WP.Content.chapterOf[cur.id]) : null;
    const app = document.getElementById("app"); if (app && ch) app.style.setProperty("--world", ch.color);
    stageEl.innerHTML = '<div class="stage-head"><span class="badge">' + U.ICON[type === "pick" ? "intro" : type === "reverse" ? "recall" : type] + TYPE[type].label + '</span><span class="head-r">' + (kind ? '<span class="chip-s">' + kind + '</span>' : '') + '</span></div>' +
      '<div class="stage-in swap' + (opts.center === false ? "" : " center") + '">' + html + '</div><div class="stamp-layer" id="stamp"></div>';
    actEl.innerHTML = act || "";
    const bar = document.getElementById("sfill"); if (bar) bar.style.width = Math.min(100, Math.round(pos / Math.max(1, Q.length) * 100)) + "%";
    document.dispatchEvent(new CustomEvent("wp:progress", { detail: pos / Math.max(1, Q.length) }));
    document.dispatchEvent(new CustomEvent("wp:step", { detail: { pos: Math.min(Q.length, pos + 1), total: Q.length } }));
    lockUntil = performance.now() + 260;
  }
  const locked = () => performance.now() < lockUntil;
  const contBtn = l => '<button class="primary" data-act="next" disabled>' + (l || "המשך") + ' <span class="kbd">↵</span></button>';
  function armContinue() { const b = actEl.querySelector('[data-act="next"]'); if (b) setTimeout(() => { b.disabled = false; }, 280); }
  const playBtns = () => '<div class="audio"><button class="play" data-act="sayword" aria-label="השמעת המילה">' + U.ICON.play + '</button><button class="play slow" data-act="sayslow" aria-label="השמעה איטית">0.7×</button></div>';
  const fit = (s, big, mid, small) => s.length > 14 ? small : s.length > 9 ? mid : big;
  const marked = (ex, size) => '<p class="sent"' + (size ? ' style="font-size:' + size + 'px"' : '') + '>' + U.esc(ex.pre) + '<mark>' + U.esc(ex.ans) + '</mark>' + U.esc(ex.post) + '</p>';
  const letters = (w) => '<span class="drop">' + [...w].map((c, i) => '<i style="--i:' + i + '">' + (c === " " ? "&nbsp;" : U.esc(c)) + '</i>').join("") + '</span>';
  function stamp(text, kind) {
    const s = $("#stamp"); if (!s) return;
    s.innerHTML = '<div class="stampmark ' + (kind || "ok") + '">' + text + '</div>';
  }
  function setCombo() {
    const cb = document.getElementById("combo"); if (!cb) return;
    if (combo >= 3) { cb.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="#FF7A59"/><path d="M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1-3 1 1 2 1 2-2z" fill="#FFD27A"/></svg>' + combo; cb.classList.remove("up"); void cb.offsetWidth; cb.classList.add("up", "on"); }
    else cb.classList.remove("on");
  }

  function render() {
    clearTimeout(autoT);
    if (pos >= Q.length && !(R.refill && refill())) return onEnd(R.summary());
    if (sinceMatch >= 8 && matches < 2 && seen.length >= 4 && Q[pos].kind !== "match") Q.splice(pos, 0, { kind: "match" });
    cur = Q[pos]; answered = false;
    if (!halfDone && Q.length >= 8 && pos >= Q.length / 2) { halfDone = true; setTimeout(() => { document.dispatchEvent(new CustomEvent("wp:react", { detail: "half" })); U.quip("half", "h", true, pos); }, 450); }
    if (cur.kind === "match") { cur.type = "match"; return renderMatch(); }
    const it = item(cur.id), s = st(cur.id) || {};
    cur.type = cur.kind === "intro" ? "intro" : X.choose(cur, s, prev);
    cur.ex = cur.kind === "intro" ? it.examples[0] : pickExample(it, s);
    if (seen.indexOf(cur.id) === -1) seen.push(cur.id);
    ({ intro: renderIntro, listen: renderListen, gap: renderGap, recall: renderRecall, scene: renderScene, pick: renderPick, reverse: renderReverse, build: renderBuild, conv: renderConv, say: renderSay, lu: renderLU })[cur.type](it);
    paintScenes();
  }

  function renderIntro(it) {
    paint("intro",
      '<div class="intro-art"><canvas class="sc-paint" aria-hidden="true"></canvas><span class="ribbon">מילה חדשה</span>' + (it.pic ? '<div class="pic" aria-hidden="true">' + U.PICS[it.pic] + '</div>' : '') + '</div>' +
      '<p class="word" style="font-size:' + fit(it.en, 48, 38, 30) + 'px">' + letters(it.en) + '</p>' +
      '<div class="ltr-row"><div class="stress">' + it.stress + ' · ' + U.esc(it.pos) + '</div>' + playBtns() + '</div>' +
      '<p class="mean">' + U.esc(it.he) + '</p>' + marked(E()) +
      '<div class="tagrow">' + it.domains.map(d => '<span class="dtag">' + ({ daily: "יומיום", business: "עסקים", talk: "שיחה", shows: "סדרות" }[d] || d) + '</span>').join("") + '<span class="dtag lv">' + it.level + '</span></div>',
      '<div class="pair2"><button class="ghost" data-act="known">כבר מכירה</button><button class="primary" data-act="introdone">הבנתי <span class="kbd">↵</span></button></div>');
    U.say([it.en, E().plain]);
    if (!firstNewShown) { firstNewShown = true; U.quip("firstNew", "w", true, pos); } else U.face("w");
  }

  function optTiles(opts, english) {
    const short = opts.every(o => (english ? o.item.en : o.item.he).length <= (english ? 16 : 18));
    return '<div class="tiles' + (short ? " grid" : "") + (english ? " en-tiles" : "") + '">' + opts.map((o, i) =>
      '<button class="gtile c' + i + '" data-act="pick" data-i="' + i + '"><span class="shape">' + SHAPES[i] + '</span><span class="tt">' + U.esc(english ? o.item.en : o.item.he) + '</span></button>').join("") + '</div>';
  }

  /* Think first: options stay hidden until she commits to "I've got it" or "not coming to me". */
  const thinkWrap = (html, what) => !cur.think ? html :
    '<div class="think5" id="think"><p class="think-q">' + what + '</p><div class="pair2"><button class="ghost" data-act="think-no">לא עולה לי</button><button class="primary" data-act="think-yes">יש לי</button></div><p class="think-n">"יש לי" נבדק מיד בבחירה. טעות אחרי "יש לי" נספרת כשליפה שלא הצליחה.</p></div><div class="opts-hid" id="optsw">' + html + '</div>';
  function thinkReveal(yes) {
    if (!cur.think || cur.claim !== undefined || locked()) return;
    cur.claim = !!yes; const t = $("#think") || document.getElementById("think"); if (t) t.remove();
    const w = document.getElementById("optsw"); if (w) w.classList.remove("opts-hid");
    U.tone(yes ? "flip" : "tap"); U.pose(null, yes ? "point" : "think", yes ? "k" : "t");
    lockUntil = performance.now() + 280;
  }
  /* Phrase builder: the situation alone, a chance to recall, then the phrase is assembled from word tiles.
     Tiles make it assembly, not free recall: it is measured as its own level. */
  const bwords = it => it.en.replace(/[?!.]/g, "").trim().split(/\s+/);
  function renderBuild(it) {
    const words = bwords(it), dec = (it.build && it.build.decoys) || [];
    const tiles = X.shuffle(words.map((w, i) => ({ w, ord: i })).concat(dec.map(w => ({ w, ord: -1 }))));
    cur.words = words; cur.tiles = tiles; cur.placed = [];
    paint("build",
      '<p class="prompt">איך אומרים את זה באנגלית?</p>' +
      '<div class="sit5"><b class="he5">' + U.esc(it.he) + '</b><span>' + U.esc(it.sit || "") + '</span></div>' +
      '<div class="bslots" id="bslots" dir="ltr">' + words.map((w, i) => '<button class="bslot" data-act="bslot" data-s="' + i + '" aria-label="מקום ' + (i + 1) + '"></button>').join("") + '</div><div id="fb"></div>',
      thinkWrap('<div class="bpool" id="bpool" dir="ltr">' + tiles.map((t, k) => '<button class="btile" data-act="btile" data-k="' + k + '" data-ord="' + t.ord + '">' + U.esc(t.w) + '</button>').join("") + '</div>' +
        '<p class="tray-hint">געי במילים לפי הסדר. נגיעה במילה שכבר במקום מחזירה אותה.</p>', "נסי להיזכר בביטוי לפני שתראי את המילים."));
  }
  function buildTap(k) {
    if (answered || locked() || cur.claim === undefined) return;
    if (cur.placed.indexOf(k) !== -1 || cur.placed.length >= cur.words.length) return;
    cur.placed.push(k); U.tone("tap"); drawBuild();
    clearTimeout(cur.bt); if (cur.placed.length === cur.words.length) cur.bt = setTimeout(checkBuild, 380);
  }
  function buildBack(i) {
    if (answered || cur.placed[i] === undefined) return;
    clearTimeout(cur.bt); cur.placed.splice(i, 1); drawBuild();
  }
  function drawBuild() {
    stageEl.querySelectorAll(".bslot").forEach((b, i) => { const k = cur.placed[i]; b.textContent = k === undefined ? "" : cur.tiles[k].w; b.classList.toggle("filled", k !== undefined); });
    actEl.querySelectorAll(".btile").forEach(b => b.classList.toggle("used", cur.placed.indexOf(+b.dataset.k) !== -1));
  }
  function checkBuild() {
    if (answered) return; answered = true;
    const it = item(cur.id), built = cur.placed.map(k => cur.tiles[k].w), ok = built.map(w => w.toLowerCase()).join(" ") === cur.words.map(w => w.toLowerCase()).join(" ");
    const slots = $("#bslots"); slots.classList.add(ok ? "ok" : "bad");
    stageEl.querySelectorAll(".bslot").forEach((b, i) => { b.disabled = true; if (!ok && (built[i] || "").toLowerCase() !== cur.words[i].toLowerCase()) b.classList.add("wrong"); });
    actEl.querySelectorAll(".btile").forEach(b => b.disabled = true);
    const pool = document.getElementById("optsw"); if (pool) pool.classList.add("done");
    const near = it.build && it.build.near ? Object.keys(it.build.near).find(n => n.toLowerCase().replace(/[?!.]/g, "") === built.join(" ").toLowerCase()) : null;
    if (ok) { U.tone("ok"); U.burst(slots); U.fly(slots, meter(), "+1 ★"); $("#fb").innerHTML = U.fb(true, cur.claim ? "נבנה, ושלפת לפני שראית את המילים." : "נבנה נכון.", null, marked(E(), 16)); }
    else { U.tone("bad"); $("#fb").innerHTML = U.fb(false, "הביטוי:", it, near ? '<div class="diff">' + U.esc(it.build.near[near]) + '</div>' : marked(E(), 16)); }
    actEl.insertAdjacentHTML("beforeend", contBtn());
    U.say(it.en, .9); settle(ok);
  }
  function renderPick(it) {
    const ex = X.pick(it); cur.opts = ex.opts;
    paint("pick",
      '<p class="prompt">מה פירוש המילה?</p>' +
      '<div class="marquee"><div class="bulbs" aria-hidden="true"></div><p class="word mq" style="font-size:' + fit(it.en, 40, 32, 26) + 'px">' + U.esc(it.en) + '</p><button class="mini-play" data-act="sayword" aria-label="השמעה">' + U.ICON.play + '</button></div>' +
      marked(E(), 16) + '<div id="fb"></div>',
      optTiles(cur.opts, false));
    U.say(it.en, .9);
  }

  function renderReverse(it) {
    const ex = X.reverse(it); cur.opts = ex.opts;
    paint("reverse",
      '<p class="prompt">איך אומרים באנגלית?</p>' +
      '<div class="post5"><span class="stamp5" aria-hidden="true">' + U.person(cast()[1], "h") + '</span><p>' + U.esc(it.he) + '</p></div>' +
      '<p class="sent dim" style="font-size:16px">' + U.esc(E().pre) + '<span class="blank-line">&nbsp;</span>' + U.esc(E().post) + '</p><div id="fb"></div>',
      thinkWrap(optTiles(cur.opts, true), "נסי לשלוף את הביטוי באנגלית לפני שתראי אפשרויות."));
  }

  function renderListen(it) {
    const ex = X.listen(it); cur.opts = ex.opts;
    paint("listen",
      '<p class="prompt">הקשיבי. מה פירוש המילה?</p>' +
      '<div class="orb-wrap"><canvas id="orb" width="520" height="300" aria-hidden="true"></canvas>' +
      '<button class="orb-play" data-act="listenplay" aria-label="השמעה שוב"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M6 4v16l14-8z" fill="currentColor"/></svg></button>' +
      '<button class="orb-slow" data-act="listenslow" aria-label="השמעה איטית">0.7×</button></div>' +
      '<div class="reveal-word" id="rw"><span class="q">? ? ?</span></div><div id="fb"></div>',
      optTiles(cur.opts, false));
    startOrb();
    U.say([it.en, E().plain], .9);
  }

  function renderGap(it) {
    const ex = X.gap(it); cur.why = ex.why;
    const e = E();
    const capAs = t => /^[A-Z]/.test(e.ans) ? t.charAt(0).toUpperCase() + t.slice(1) : /^[a-z]/.test(e.ans) && /^[A-Z][a-z]/.test(t) && !/^I\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;   // options never give the answer away by case
    cur.opts = X.shuffle([e.ans].concat(it.distractors.slice(0, 2).map(d => capAs(d.t))).concat(cur.think ? X.near(it, 1).map(x => capAs(x.en)).filter(t => t !== e.ans).slice(0, 1) : []));
    paint("gap",
      '<p class="prompt">איזו מילה משלימה את המשפט?</p>' +
      '<div class="scene5"><canvas class="sc-paint" aria-hidden="true"></canvas><span class="av">' + U.person(cast()[e.plain.length % 2], "n") + '</span><div class="ticket sbub"><p class="gap-sent">' + U.esc(e.pre) + '<span class="slot" id="slot">' + U.esc(e.ans) + '</span>' + U.esc(e.post) + '</p></div></div><div id="fb"></div>',
      thinkWrap('<p class="tray-hint">גררי אריח אל החסר, או געי בו</p><div class="tray" id="tray">' + cur.opts.map((t, i) => '<button class="tile key" data-i="' + i + '">' + U.esc(t) + '</button>').join("") + '</div>', "איזו מילה חסרה? נסי לשלוף אותה לפני שתראי אפשרויות."));
    $("#slot").style.minWidth = Math.max(3.6, e.ans.length * .52) + "em";
  }

  function renderRecall(it) {
    const e = E();
    paint("recall",
      '<div class="flip" id="flip"><div class="flip-in">' +
      '<div class="face front"><p class="sub" style="color:#4B3FA8">איך אומרים באנגלית:</p><p class="mean" style="font-size:25px">' + U.esc(it.he) + '</p>' +
      '<p class="sent" style="font-size:17px">' + U.esc(e.pre) + '<span class="blank-line">&nbsp;</span>' + U.esc(e.post) + '</p><div id="hint"></div>' +
      '<p class="sub">אמרי את המילה בראש. בלי להקליד ובלי לדבר.</p><span class="tapme">געי בכרטיס כדי להפוך</span></div>' +
      '<div class="face back holo"><div class="ltr-row"><p class="word" style="font-size:' + fit(it.en, 40, 32, 26) + 'px;min-width:0">' + U.esc(it.en) + '</p>' + playBtns() + '</div><div class="stress">' + it.stress + '</div><p class="mean" style="font-size:18px">' + U.esc(it.he) + '</p>' + marked(e, 17) + '</div>' +
      '</div></div>',
      '<div class="pair2"><button class="ghost" data-act="hint">רמז</button><button class="primary" data-act="reveal">הפכי</button></div>');
  }

  function renderScene(it) {
    const sc = X.SCENES[it.scene]; cur.sc = sc; cur.found = 0; cur.misses = 0; cur.tapped = {};
    paint("scene",
      '<p class="prompt">' + sc.prompt + '</p><p class="sub" style="margin-top:-6px">' + sc.sub + '</p>' +
      '<div class="scene" id="scene" style="aspect-ratio:' + sc.ratio + '"><img src="' + sc.src + '" alt="">' +
      sc.spots.map((s, i) => '<button class="hs" data-act="spot" data-i="' + i + '" aria-label="' + U.esc(s.en) + '" style="left:' + s.x + '%;top:' + s.y + '%;width:' + s.w + '%;height:' + s.h + '%"></button>').join("") +
      '<div id="cap"></div></div>' + (sc.need > 1 ? '<div class="found" id="found">' + Array.from({ length: sc.need }, () => '<i></i>').join("") + '</div>' : '') + '<div id="fb"></div>', '');
    U.quip("scene", "w", false, pos);
  }

  function renderMatch() {
    matches++; sinceMatch = 0;
    const ex = X.match(seen, matches === 2); cur.ex = ex; cur.done = 0; cur.miss = {}; cur.sel = null;
    const audio = ex.audio;
    paint("match",
      '<p class="prompt">' + (audio ? "חברי כל צליל למשמעות שלו" : "חברי כל מילה למשמעות שלה") + '</p>' +
      '<p class="sub" style="margin-top:-6px">' + (audio ? "געי ברמקול כדי לשמוע, ואז במשמעות." : "געי במילה ואז במשמעות, או גררי ביניהן.") + '</p>' +
      '<div class="match" id="match"><svg class="match-svg" id="msvg"></svg>' +
      '<div class="mcol">' + ex.right.map(w => '<button class="mt he-t" data-side="he" data-id="' + w.id + '">' + U.esc(w.he) + '</button>').join("") + '</div>' +
      '<div class="mcol">' + ex.left.map(w => audio
        ? '<button class="mt snd" data-side="en" data-id="' + w.id + '" aria-label="השמעת מילה">' + U.ICON.play + '</button>'
        : '<button class="mt en-t" data-side="en" data-id="' + w.id + '">' + U.esc(w.en) + '</button>').join("") + '</div></div><div id="fb"></div>', '');
    U.quip("match", "h", false, pos);
  }

  /* ---------- listening orb (canvas) ---------- */
  function startOrb() {
    const c = $("#orb"); if (!c) return;
    const ctx = c.getContext("2d"); const t0 = performance.now();
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cols = ["246,195,91", "255,242,220", "127,184,174", "224,121,94"];
    const draw = () => {
      if (!c.isConnected) return;
      const t = (performance.now() - t0) / 1000, wrap = c.parentNode, live = wrap && wrap.classList.contains("playing") ? 1 : 0.22;
      ctx.clearRect(0, 0, c.width, c.height);
      const cx = c.width / 2, cy = c.height / 2;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + .01; a += Math.PI / 90) {
          const amp = live * (14 + k * 6) * Math.sin(a * (3 + k) + t * (2.2 + k * .7)) * Math.sin(t * 1.3 + k);
          const r = 78 + k * 10 + amp;
          const x = cx + Math.cos(a) * r * 1.35, y = cy + Math.sin(a) * r * .82;
          if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(" + cols[k] + "," + (0.85 - k * .15) + ")"; ctx.lineWidth = 4 - k * .6; ctx.stroke();
      }
      if (!reduce) orb = requestAnimationFrame(draw);
    };
    draw();
  }
  function stopOrb() { if (orb) cancelAnimationFrame(orb); orb = null; }

  /* ---------- M5.5: scenes, cast and the three new games ---------- */
  const chIcon = () => { const ch = WP.Content.chapters().find(c => c.id === WP.Content.chapterOf[cur.id]); return ch ? ch.icon : "chat"; };
  const cast = () => U.castFor(chIcon());
  function paintScenes() {
    const trk = WP.Adapt ? WP.Adapt.track(WP.Content.chapterOf[cur.id]) : "daily";
    stageEl.querySelectorAll("canvas.sc-paint").forEach(cv => { if (!cv.parentNode.classList.contains("intro-art")) cv.parentNode.style.backgroundImage = "url(img/ch61-" + trk + ".jpg)"; });
  }
  const capAsFor = ans => t => /^[A-Z]/.test(ans) ? t.charAt(0).toUpperCase() + t.slice(1) : /^[a-z]/.test(ans) && /^[A-Z][a-z]/.test(t) && !/^I\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  const splitGap = t => { const m = t.match(/^(.*)\{(.+)\}(.*)$/); return m ? { pre: m[1], ans: m[2], post: m[3] } : null; };

  function renderConv(it) {
    const cv = it.conv, other = cv.with || cast()[0], P = U.CAST[other] || U.CAST.ava;
    const gi = cv.lines.findIndex(l => /\{[^}]+\}/.test(l.t)), g = splitGap(cv.lines[gi].t), cap = capAsFor(g.ans);
    const why = {}; (it.distractors || []).forEach(d => { why[cap(d.t)] = d.why; });
    cur.gopts = X.shuffle([{ t: g.ans, ok: true }].concat((it.distractors || []).slice(0, 2).map(d => ({ t: cap(d.t), ok: false, why: d.why }))));
    cur.conv = { other, gi, g };
    let d = 0;
    const bubble = (l, k) => {
      const me = l.who === "me", hidden = k > gi, delay = (d += k ? .55 : .15);
      const text = k === gi ? U.esc(g.pre) + '<span class="slot" id="slot">&nbsp;</span>' + U.esc(g.post) : U.esc(l.t);
      return '<div class="cb ' + (me ? "me" : "them") + (hidden ? " later" : "") + (k === gi ? " gapl" : "") + '" style="--d:' + (hidden ? 0 : delay).toFixed(2) + 's">' + (me ? "" : '<span class="av" data-av="' + k + '">' + U.person(other, "n") + '</span>') + '<p dir="ltr">' + (me ? "" : '<b>' + P.n + '</b>') + text + '</p>' + (me ? '<span class="av me">' + U.avatar() + '</span>' : "") + '</div>';
    };
    paint("conv", '<p class="prompt">השלימי את השיחה</p><div class="conv5" id="conv">' + cv.lines.map(bubble).join("") + '</div><div id="fb"></div>',
      '<div class="replies" id="optsw">' + cur.gopts.map((o, i) => '<button class="reply5" data-act="gpick" data-i="' + i + '"><span class="en">' + U.esc(o.t) + '</span></button>').join("") + '</div>', { center: false });
    U.sayLines(cv.lines.slice(0, gi).map(l => ({ t: l.t, v: l.who === "me" ? "me" : cv.with })));
  }

  function renderSay(it) {
    const sy = it.say, other = sy.with || cast()[0];
    cur.gopts = X.shuffle(sy.opts.map(o => Object.assign({}, o)));
    paint("say", '<p class="prompt">מה היית אומרת?</p>' +
      '<div class="say5"><canvas class="sc-paint" aria-hidden="true"></canvas><div class="say-sit"><span class="av">' + U.person(other, "n") + '</span><p>' + U.esc(sy.sit) + '</p></div></div><div id="fb"></div>',
      '<div class="sayopts" id="optsw">' + cur.gopts.map((o, i) => '<button class="sayo" data-act="gpick" data-i="' + i + '"><span class="en" dir="ltr">' + U.esc(o.t) + '</span><em class="tag"></em></button>').join("") + '</div>', { center: false });
  }

  function renderLU(it) {
    const lu = it.lu, c2 = cast();
    cur.gopts = lu.opts.map((t, i) => ({ t, ok: i === (lu.ok || 0) })); cur.gopts = X.shuffle(cur.gopts);
    const speakers = [...new Set(lu.lines.map(l => l.v || "a"))];
    paint("lu", '<p class="prompt">הקשיבי. הטקסט יופיע אחרי התשובה.</p>' +
      '<div class="lu5-stage">' + speakers.map((v, k) => '<div class="lu-p" data-v="' + v + '">' + U.person(c2[k] || "ava", "n") + '<span class="bars">' + '<i></i>'.repeat(5) + '</span></div>').join("") +
      '<div class="lu-ctl"><button class="orb-play" data-act="luplay" aria-label="השמעה שוב"><svg width="26" height="26" viewBox="0 0 24 24"><path d="M6 4v16l14-8z" fill="currentColor"/></svg></button><button class="orb-slow" data-act="luslow" aria-label="השמעה איטית">0.7×</button></div></div>' +
      '<p class="lu-q">' + U.esc(lu.q) + '</p><div class="lu-tr" id="lutr" dir="ltr" hidden>' + lu.lines.map(l => '<p><b>' + U.esc((U.CAST[c2[speakers.indexOf(l.v || "a")]] || U.CAST.ava).n) + ':</b> ' + U.esc(l.t).replace(/\{([^}]+)\}/, "<mark>$1</mark>") + '</p>').join("") + '</div><div id="fb"></div>',
      '<div class="tiles" id="optsw">' + cur.gopts.map((o, i) => '<button class="gtile lu-o c' + i + '" data-act="gpick" data-i="' + i + '"><span class="shape">' + SHAPES[i % 4] + '</span><span class="tt">' + U.esc(o.t) + '</span></button>').join("") + '</div>', { center: false });
    luPlay(.92);
  }
  function luPlay(rate) { const lu = item(cur.id).lu; if (!lu) return; U.sayLines(lu.lines.map(l => ({ t: l.t.replace(/[{}]/g, ""), v: "l" + (l.v || "a") })), rate); }

  function gpick(i) {
    if (answered || locked()) return; answered = true;
    const it = item(cur.id), o = cur.gopts[i], ok = !!o.ok, btns = actEl.querySelectorAll('[data-act="gpick"]'), btn = btns[i];
    btns.forEach((b, j) => { b.disabled = true; b.classList.add(cur.gopts[j].ok ? "ok" : j === i ? "bad" : "dim"); });
    if (cur.type === "conv") {
      const slot = $("#slot"), cv = it.conv, other = cur.conv.other;
      slot.textContent = o.t; slot.classList.add("filled", ok ? "ok" : "bad", "land");
      const av = stageEl.querySelectorAll(".cb.them .av");
      const react = mood => av.forEach(a => { a.innerHTML = U.person(other, mood); });
      if (ok) { react("h"); stageEl.querySelectorAll(".cb.later").forEach((b, k) => { b.style.setProperty("--d", (.35 + k * .6).toFixed(2) + "s"); b.classList.remove("later"); }); U.sayLines(cv.lines.slice(cur.conv.gi).map(l => ({ t: l.t.replace(/[{}]/g, ""), v: l.who === "me" ? "me" : cv.with }))); }
      else { react("s"); const g0 = cur.conv.g; setTimeout(() => { if (!slot.isConnected) return; slot.textContent = g0.ans; slot.classList.remove("bad"); slot.classList.add("ok"); react("t"); }, 900); }
      $("#fb").innerHTML = ok ? U.fb(true, "השיחה זורמת.", it) : U.fb(false, "מה שהיה נאמר:", it, o.why ? '<div class="diff">' + U.esc(o.why) + '</div>' : "");
    } else if (cur.type === "say") {
      btns.forEach((b, j) => { const g = cur.gopts[j], tg = b.querySelector(".tag"); tg.textContent = g.ok ? "טבעי" : (g.tag || "לא מתאים"); });
      const okOpt = cur.gopts.find(g => g.ok);
      $("#fb").innerHTML = ok ? U.fb(true, okOpt.why || "בדיוק כך אומרים את זה.", it) : U.fb(false, o.why || "", it, '<div class="diff">הטבעי: <bdi class="en">' + U.esc(okOpt.t) + '</bdi></div>');
      U.say(okOpt.t, .92);
    } else if (cur.type === "lu") {
      const tr = $("#lutr"); if (tr) tr.hidden = false;
      $("#fb").innerHTML = ok ? U.fb(true, it.lu.why || "הבנת את הכוונה.", it) : U.fb(false, it.lu.why || "", it);
    }
    U.tone(ok ? "ok" : "bad");
    if (ok) { U.burst(btn); U.fly(btn, meter(), "+1 ★"); }
    actEl.insertAdjacentHTML("beforeend", contBtn());
    settle(ok);
  }

  /* ---------- outcomes ---------- */
  function settle(ok, partial) {
    prev = cur.type; sinceMatch++;
    if (cur.id) {
      const r = res[cur.id], s = Object.assign(WP.Sched.fresh(), st(cur.id) || {});
      WP.Sched.track(s, cur.type, ok);
      if (WP.Mem && cur.kind !== "intro") {
        const delayed = cur.kind === "review" || (cur.kind === "check" && cur.stage === 2), firstTry = r.firstOk === null, good = !!ok && !partial;
        const sk = (E() && (E().plain || (E().pre + E().ans))) ? String(E().plain || (E().pre + E().ans)).slice(0, 48) : "";
        if (cur.think && cur.claim === true) { WP.Mem.record(s, "rcl", good); if (cur.type === "gap") WP.Mem.record(s, "ctx", good, { s: sk }); if (good) r.recalled = true; else r.claimMiss = true; }
        if (cur.type === "build") { WP.Mem.record(s, "asm", good); if (good) r.assembled = true; }
        else if (cur.type === "recall") WP.Mem.record(s, "rcl", good, { self: true });
        if (delayed) WP.Mem.record(s, "rec", !!ok);
        if (cur.kind === "review" && firstTry) WP.Store.touchProfile(p => WP.Mem.log(p, cur.claim === true ? "rcl" : "rec", good));
        else if (cur.claim === true) WP.Store.touchProfile(p => WP.Mem.claim(p, good));
        if (good && cur.claim !== true && cur.type !== "recall" && cur.type !== "build") r.recogOnly = true;
      }
      s.upd = WP.Store.now(); WP.Store.putItem(cur.id, s);
      answeredIds[cur.id] = 1;
      if (r.firstOk === null && cur.kind !== "intro") r.firstOk = !!ok && !partial;
      if (partial) r.partial = true;
      if (!ok) { r.failed = true; if (!r.missKind) r.missKind = cur.type === "build" ? "asm" : cur.type === "recall" ? "self" : "rec"; }
      if (cur.kind === "review") { if (ok && !partial) r.learned = true; else insert({ kind: "check", id: cur.id, stage: 2, lastType: cur.type }, 2); }
      else if (cur.kind === "check") {
        r.tries = (r.tries || 0) + 1;
        if (cur.stage === 1) { if (ok) insert({ kind: "check", id: cur.id, stage: 2, lastType: cur.type }, 3); else if (r.tries < 4) insert({ kind: "check", id: cur.id, stage: 1, lastType: cur.type }, 2); }
        else { if (ok && !partial) r.learned = true; else if (r.tries < 5) insert({ kind: "check", id: cur.id, stage: 2, lastType: cur.type }, 3); }
      }
    }
    if (ok && !partial) {
      combo++; best = Math.max(best, combo); U.face("h"); U.hop(); stamp(["בול!", "נכון!", "יש!", "מעולה!"][Math.floor(Math.random() * 4)], "ok");
      stats.ok[cur.type] = (stats.ok[cur.type] || 0) + 1; stats.stars++; addStar();
      if (cur.kind === "review") stats.reviewGood++;
      U.peek(combo >= 6 ? "wow" : "cheer");
      const was = st(cur.id) || {}, rr = cur.id ? res[cur.id] : null;
      if (combo !== 3 && combo !== 6 && combo !== 9) U.quip(cur.kind === "review" && was.ivl >= 2 ? "longRecall" : rr && rr.failed ? "recover" : "ok1", "h", false, pos);
      anyOk = true;
    }
    else if (!ok) { U.peek("oops"); U.quip("miss1", "s", false, pos); combo = 0; stamp("לא הפעם", "bad"); }
    else stamp("כמעט", "mid");
    setCombo();
    if (ok && !partial && (combo === 3 || combo === 5 || (combo >= 10 && combo % 5 === 0))) { document.dispatchEvent(new CustomEvent("wp:react", { detail: "streak" })); document.dispatchEvent(new CustomEvent("wp:react", { detail: "streak:" + combo })); }
    if (combo === 3) { U.tone("combo"); U.quip("combo3", "h", false, pos); } else if (combo === 6) { U.tone("combo"); U.quip("combo6", "h", true, pos); } else if (combo === 9) { U.tone("combo"); U.quip("combo9", "w", true, pos); }
    armContinue();
    if (U.prefs().auto && ok && !partial) autoT = setTimeout(next, 1300);
  }
  function ink(btn, color, big) {
    if (!btn || document.body.classList.contains("calm")) return;
    const r = btn.getBoundingClientRect(), p = lastPt && lastPt.x >= r.left && lastPt.x <= r.right && lastPt.y >= r.top && lastPt.y <= r.bottom ? lastPt : { x: r.left + r.width * .85, y: r.top + r.height / 2 };
    const d = document.createElement("span"); d.className = "ink"; const R = Math.hypot(r.width, r.height) * (big ? 1.1 : .5);
    d.style.cssText = "left:" + (p.x - r.left - R) + "px;top:" + (p.y - r.top - R) + "px;width:" + 2 * R + "px;height:" + 2 * R + "px;background:" + color;
    btn.prepend(d);
  }
  const meter = () => document.getElementById("sstars") || document.getElementById("strack");
  function addStar() {
    const p = document.getElementById("sstars"); if (!p) return;
    setTimeout(() => { const b = p.querySelector("b"); if (b) b.textContent = (+p.dataset.base || 0) + stats.stars; p.classList.remove("bump"); void p.offsetWidth; p.classList.add("bump"); }, 650);
  }

  function pick(i) {
    if (answered || locked() || (cur.think && cur.claim === undefined)) return; answered = true;
    const it = item(cur.id), o = cur.opts[i];
    const btns = actEl.querySelectorAll('[data-act="pick"]');
    btns.forEach((b, j) => { b.disabled = true; if (cur.opts[j].ok) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); else b.classList.add("dim"); });
    const btn = btns[i];
    const rw = $("#rw"); if (rw) rw.innerHTML = '<span class="w">' + U.esc(it.en) + '</span>';
    if (o.ok) { ink(btn, "var(--sage)", true); U.tone("ok"); U.burst(btn); U.fly(btn, meter(), "+1 ★"); $("#fb").innerHTML = U.fb(true, "נכון", cur.type === "pick" ? null : it, cur.type === "listen" ? marked(E(), 16) : ""); }
    else {
      ink(btn, "rgba(180,83,47,.16)", false); U.tone("bad"); const c = WP.Content.confusion(o.item.id, it.id);
      $("#fb").innerHTML = U.fb(false, c ? "בלבול קלאסי. ההבדל:" : "התשובה:", c ? null : it, c ? U.diff(c) : '');
      if (c) U.quip("confuse", "w", false, pos);
    }
    actEl.insertAdjacentHTML("beforeend", contBtn());
    U.say(cur.type === "reverse" ? [it.en, E().plain] : E().plain, .95); settle(o.ok);
  }

  function placeTile(i) {
    if (answered || locked() || (cur.think && cur.claim === undefined)) return; answered = true;
    const it = item(cur.id), e = E(), t = cur.opts[i], ok = t === e.ans, slot = $("#slot");
    actEl.querySelectorAll(".tile").forEach((b, j) => { b.disabled = true; if (j === i) b.classList.add("ghost"); });
    slot.textContent = t; slot.classList.add("filled", ok ? "ok" : "bad", "land");
    const ticket = $(".ticket"); if (ticket) ticket.classList.add(ok ? "won" : "lost");
    U.tone(ok ? "ok" : "bad");
    if (ok) { U.burst(slot); U.fly(slot, meter(), "+1 ★"); $("#fb").innerHTML = U.fb(true, "בול", it); }
    else {
      $("#fb").innerHTML = U.fb(false, "המילה הנכונה:", it, '<div class="diff">' + U.esc(cur.why[t] || "") + '</div>');
      setTimeout(() => { slot.textContent = e.ans; slot.classList.remove("bad"); slot.classList.add("ok"); }, 700);
    }
    const h = actEl.querySelector(".tray-hint"); if (h) h.remove();
    actEl.insertAdjacentHTML("beforeend", contBtn());
    U.say(e.plain, .95); settle(ok);
  }

  function reveal() {
    if (answered || locked()) return;
    const it = item(cur.id); U.tone("flip"); $("#flip").classList.add("done");
    U.say([it.en, E().plain]);
    actEl.innerHTML = '<p class="honest">ידעת לפני שהפכת? (דיווח עצמי)</p><div class="rate"><button class="opt" data-act="self" data-v="no">לא ידעתי</button><button class="opt" data-act="self" data-v="almost">כמעט</button><button class="opt" data-act="self" data-v="yes">ידעתי</button></div>';
    answered = "reveal"; lockUntil = performance.now() + 450;
  }
  function selfRate(v) {
    if (answered !== "reveal" || locked()) return; answered = true;
    const ok = v === "yes", partial = v === "almost" || (ok && cur.hinted);
    U.tone(v === "yes" ? "ok" : v === "almost" ? "flip" : "bad");
    if (ok && !cur.hinted) U.fly($(".face.back .word"), meter(), "+1 ★");
    const msg = v === "yes" ? (cur.hinted ? "יפה. עם רמז זה נספר כחצי, והיא תחזור." : "נרשם כשליפה.") : v === "almost" ? "כמעט זה התחלה טובה. היא תחזור עוד מעט." : "עכשיו ראית אותה. היא תחזור עוד מעט.";
    actEl.innerHTML = U.fb(v === "yes" ? true : null, msg) + contBtn();
    settle(ok || v === "almost", partial || v === "almost");
  }
  function hint() {
    if (answered || locked()) return;
    const it = item(cur.id); cur.hinted = true;
    $("#hint").innerHTML = '<span class="hint">רמז: מתחילה ב-<bdi class="en">' + U.esc(it.hint[0]) + '</bdi> · ' + U.esc(it.hint[1]) + '</span>';
  }
  function spot(i) {
    if (answered === true || locked()) return;
    const sc = cur.sc, s = sc.spots[i], btn = stageEl.querySelectorAll(".hs")[i], it = item(cur.id);
    if (cur.tapped[i]) return; cur.tapped[i] = true;
    btn.classList.add(s.ok ? "ok" : "no");
    $("#cap").innerHTML = '<div class="cap"><span class="en">' + U.esc(s.en) + '</span>' + s.he + '</div>';
    U.say(s.en, .95);
    if (s.ok) { cur.found++; U.tone("pair"); U.burst(btn); const f = stageEl.querySelectorAll("#found i")[cur.found - 1]; if (f) f.classList.add("on"); }
    else { cur.misses++; U.tone("bad"); U.face("s"); }
    if (cur.found >= sc.need) {
      answered = true; const ok = cur.misses === 0;
      $("#fb").innerHTML = U.fb(ok ? true : null, ok ? "ראית בדיוק." : "מצאת. עכשיו את יודעת גם מה זה לא.", it);
      U.fly(btn, meter(), "+1 ★");
      actEl.innerHTML = contBtn(); settle(true, !ok);
    }
  }

  /* match: tap-tap or drag */
  let drag = null, tdrag = null;
  function matchTry(a, b) {
    if (!a || !b || a === b || a.dataset.side === b.dataset.side) return;
    if (a.dataset.id === b.dataset.id) {
      const w = item(a.dataset.id); U.tone("pair"); U.burst(b, 10); tie(a, b);
      [a, b].forEach(el => el.classList.add("done"));
      if (cur.ex.audio) [a, b].forEach(el => { if (el.dataset.side === "en") el.innerHTML = '<span class="en">' + U.esc(w.en) + '</span>'; });
      if (cur.ex.audio) U.say(w.en, .9);
      if (++cur.done === cur.ex.items.length) finishMatch();
    } else {
      U.tone("bad"); [a, b].forEach(el => { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); });
      cur.miss[a.dataset.side === "en" ? a.dataset.id : b.dataset.id] = true;
    }
  }
  function finishMatch() {
    answered = true;
    const missed = Object.keys(cur.miss);
    missed.forEach(id => { if (res[id]) res[id].partial = true; insert({ kind: "check", id: id, stage: 2 }, 2 + Math.floor(Math.random() * 3)); });
    cur.ex.items.forEach(w => { const s = Object.assign(WP.Sched.fresh(), st(w.id) || {}); WP.Sched.track(s, "match", !cur.miss[w.id]); s.upd = WP.Store.now(); WP.Store.putItem(w.id, s); });
    const ok = missed.length === 0; if (ok) stats.matchPerfect++;
    $("#fb").innerHTML = U.fb(ok ? true : null, ok ? "4 מתוך 4, בלי טעויות." : "כל הזוגות במקום. " + missed.length + (missed.length === 1 ? " מילה תחזור" : " מילים יחזרו") + " לחיזוק.");
    actEl.innerHTML = contBtn();
    const keep = cur.id; cur.id = null; settle(ok); cur.id = keep;
  }
  function clearSel() { stageEl.querySelectorAll(".mt.sel").forEach(e => e.classList.remove("sel")); if (cur) cur.sel = null; }
  function line(a, x, y) {
    const svg = $("#msvg"); if (!svg) return; const box = $("#match").getBoundingClientRect(), r = a.getBoundingClientRect();
    let l = svg.querySelector("#dragl"); if (!l) { svg.insertAdjacentHTML("beforeend", '<line id="dragl" stroke="#B4532F" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 8"/>'); l = svg.querySelector("#dragl"); }
    l.setAttribute("x1", r.left + r.width / 2 - box.left); l.setAttribute("y1", r.top + r.height / 2 - box.top); l.setAttribute("x2", x - box.left); l.setAttribute("y2", y - box.top); l.style.display = "";
  }
  function tie(a, b) {
    const svg = $("#msvg"), m = $("#match"); if (!svg || !m) return; const box = m.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const en = a.dataset.side === "en" ? ra : rb, he = a.dataset.side === "en" ? rb : ra;
    const x1 = en.right - box.left, y1 = en.top + en.height / 2 - box.top, x2 = he.left - box.left, y2 = he.top + he.height / 2 - box.top;
    svg.insertAdjacentHTML("beforeend", '<g class="knot"><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#5F8A68" stroke-width="2" stroke-linecap="round"/><circle cx="' + ((x1 + x2) / 2) + '" cy="' + ((y1 + y2) / 2) + '" r="4.5" fill="#5F8A68"/></g>');
  }

  R.bind = function () {
    document.addEventListener("pointerdown", e => {
      lastPt = { x: e.clientX, y: e.clientY };
      const rb = e.target.closest(".gtile,.tile.key,.opt,.primary,.go,.mt,.ghost");
      if (rb && !rb.disabled) { const r = rb.getBoundingClientRect(), sp = document.createElement("span"); sp.className = "ripple"; sp.style.left = (e.clientX - r.left) + "px"; sp.style.top = (e.clientY - r.top) + "px"; rb.appendChild(sp); setTimeout(() => sp.remove(), 520); }
      if (!cur || !stageEl || !document.body.contains(stageEl)) return;
      const mt = e.target.closest(".mt"); if (mt && cur.type === "match" && !answered && !locked()) { drag = { el: mt, x: e.clientX, y: e.clientY, moved: false }; return; }
      const t = e.target.closest(".tile"); if (t && !answered && !locked()) tdrag = { el: t, x: e.clientX, y: e.clientY, moved: false, ghost: null };
    });
    document.addEventListener("click", e => { if (cur && cur.type === "recall" && !answered && e.target.closest(".face.front") && !e.target.closest("button")) reveal(); });
    window.addEventListener("pointermove", e => {
      if (drag) { if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) { drag.moved = true; clearSel(); drag.el.classList.add("sel"); } if (drag.moved) line(drag.el, e.clientX, e.clientY); }
      if (tdrag) {
        if (!tdrag.moved && Math.hypot(e.clientX - tdrag.x, e.clientY - tdrag.y) > 10) { tdrag.moved = true; const g = tdrag.el.cloneNode(true); g.classList.add("drag"); document.body.appendChild(g); tdrag.ghost = g; tdrag.el.classList.add("ghost"); }
        if (tdrag.moved) { tdrag.ghost.style.left = (e.clientX - tdrag.ghost.offsetWidth / 2) + "px"; tdrag.ghost.style.top = (e.clientY - tdrag.ghost.offsetHeight / 2) + "px"; const slot = $("#slot"); if (slot) { const r = slot.getBoundingClientRect(); slot.classList.toggle("hover", e.clientX > r.left - 20 && e.clientX < r.right + 20 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24); } }
      }
    });
    window.addEventListener("pointerup", e => {
      if (drag) {
        const d = drag; drag = null; const dl = document.getElementById("dragl"); if (dl) dl.style.display = "none";
        if (d.moved) { const t = document.elementFromPoint(e.clientX, e.clientY), target = t && t.closest(".mt"); d.el.classList.remove("sel"); if (target) matchTry(d.el, target); }
        else {
          const el = d.el; if (el.dataset.side === "en" && cur.ex.audio) U.say(item(el.dataset.id).en, .9);
          if (cur.sel && cur.sel !== el && cur.sel.dataset.side !== el.dataset.side) { const a = cur.sel; clearSel(); matchTry(a, el); } else { clearSel(); el.classList.add("sel"); cur.sel = el; }
        }
      }
      if (tdrag) {
        const d = tdrag; tdrag = null;
        if (d.moved) { d.ghost.remove(); d.el.classList.remove("ghost"); const slot = $("#slot"); const over = slot && slot.classList.contains("hover"); if (slot) slot.classList.remove("hover"); if (over) placeTile(+d.el.dataset.i); }
        else placeTile(+d.el.dataset.i);
      }
    });
  };

  let leaving = false;
  function next() {
    if (leaving) return; clearTimeout(autoT); U.hush();
    if (document.body.classList.contains("calm") || !stageEl) { pos++; render(); return; }
    leaving = true; stageEl.classList.remove("enter"); stageEl.classList.add("leave"); actEl.classList.add("leave");
    setTimeout(() => { leaving = false; actEl.classList.remove("leave"); pos++; render(); }, 170);
  }
  R.act = function (a, b) {
    const it = cur && cur.id ? item(cur.id) : null;
    if (a === "next") { if (!b.disabled) next(); }
    else if (a === "introdone") { if (!locked()) { stats.newSeen++; prev = "intro"; insert({ kind: "check", id: cur.id, stage: 1, lastType: "intro" }, 1); next(); } }
    else if (a === "known") { if (!locked()) { stats.newSeen++; prev = "intro"; res[cur.id].known = true; insert({ kind: "check", id: cur.id, stage: 2, lastType: "intro" }, 2); next(); } }
    else if (a === "pick") pick(+b.dataset.i);
    else if (a === "reveal") reveal();
    else if (a === "think-yes") thinkReveal(true);
    else if (a === "btile") buildTap(+b.dataset.k);
    else if (a === "bslot") buildBack(+b.dataset.s);
    else if (a === "think-no") thinkReveal(false);
    else if (a === "gpick") gpick(+b.dataset.i);
    else if (a === "luplay") luPlay(.92);
    else if (a === "luslow") luPlay(.68);
    else if (a === "self") selfRate(b.dataset.v);
    else if (a === "hint") hint();
    else if (a === "spot") spot(+b.dataset.i);
    else if (a === "areplay") U.replay(false);
    else if (a === "aslow") U.replay(true);
    else if (a === "sayword" && it) U.say(it.en, .85);
    else if (a === "sayslow" && it) U.say(it.en, .6);
    else if (a === "listenplay" && it) U.say([it.en, E().plain], .9);
    else if (a === "listenslow" && it) U.say([it.en, E().plain], .65);
  };
  R.key = function (e) {
    const k = e.key;
    if (k === "Enter") { const p = actEl.querySelector('[data-act="next"]:not([disabled]),[data-act="introdone"],[data-act="reveal"]'); if (p) { e.preventDefault(); p.click(); } }
    else if (/^[1-4]$/.test(k)) { const o = actEl.querySelectorAll('[data-act="pick"]'); const t = o[+k - 1]; if (t && !t.disabled) { e.preventDefault(); t.click(); } }
  };
})(window.WP = window.WP || {});
