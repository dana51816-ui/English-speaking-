// M5.4 usage simulation: runs the real engine files (memory.js, journey.js and, for M5.4, adapt.js) under
// imperfect real-life usage, and compares the M5.3 engine with M5.4. It is a model, not a measurement:
//   forgetting  a review at its due time succeeds with probability A(t); late by a ratio r = elapsed/interval it
//               succeeds with A^f(r). f is the forgetting shape: "base" r, "mild" sqrt(r), "harsh" r^1.3.
//   time        minutes per question (default 0.25, i.e. 15 s); a new word costs about 4 questions.
//   behaviour   which days she plays, how long, which mode; M5.3 has no modes, so long days are extra rounds of 12.
// Run: node tools/sim-m54.js <progress.json> [days=120]
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const SEED = process.argv[2], DAYS = +(process.argv[3] || 120), DAY = 86400000;

function world(engine, seed) {
  let clock = Date.UTC(2026, 10, 28, 8), rnd = seed;
  const rand = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };
  Math.random = rand;
  global.window = { WP: {} }; const WP = global.window.WP;
  const load = f => eval(fs.readFileSync(path.join(root, f), "utf8").replace("(window.WP = window.WP || {})", "(WP)"));
  const data = JSON.parse(fs.readFileSync(SEED, "utf8")); data.profile = data.profile || {}; data.profile.focus = null; data.profile.tlog = [];
  WP.Store = { now: () => clock, dayKey: t => new Date(t).toISOString().slice(0, 10), data };
  load("app/js/content.js");
  const C = WP.Content, get = f => JSON.parse(fs.readFileSync(fs.existsSync(path.join(root, "app-m5/content", f)) ? path.join(root, "app-m5/content", f) : path.join(root, "app/content", f), "utf8"));
  const course = JSON.parse(JSON.stringify(get("course.json"))), conf = get("confusions.json");
  C.items = (course.itemFiles || ["items.json"]).flatMap(f => get(f).items);
  // so the supply of new words is never the limit, every chapter gets a few cloned stages
  course.worlds.forEach(w => w.chapters.forEach(ch => { const base = ch.stages.flatMap(s => s.items); for (let k = 1; k <= 3; k++) ch.stages.push({ id: ch.id + "x" + k, title: "x", items: base.map(id => id + "~" + k) }); }));
  const byBase = Object.fromEntries(C.items.map(i => [i.id, i]));
  course.worlds.forEach(w => w.chapters.forEach(ch => ch.stages.forEach(s => s.items.forEach(id => { if (!byBase[id]) { const b = byBase[id.split("~")[0]]; C.items.push(Object.assign({}, b, { id })); } }))));
  C.items.forEach(it => it.examples.forEach(ex => { const m = ex.s.match(/^(.*)\{(.+)\}(.*)$/); ex.pre = m[1]; ex.ans = m[2]; ex.post = m[3]; }));
  C.byId = Object.fromEntries(C.items.map(i => [i.id, i])); C.course = course; C.stages = []; C.stageOf = {}; C.chapterOf = {};
  course.worlds.forEach(w => w.chapters.forEach(ch => ch.stages.forEach((s, i) => { C.stages.push(Object.assign({}, s, { chapter: ch.id, chapterTitle: ch.title, inChapter: i })); s.items.forEach(id => { C.chapterOf[id] = ch.id; C.stageOf[id] = s.id; }); })));
  conf.pairs.forEach(p => { C.pairs[p.a + "|" + p.b] = p; C.pairs[p.b + "|" + p.a] = p; });
  load("app/js/scheduler.js"); load("app/js/exercises.js"); load("app-m5/js/memory.js"); load("app-m5/js/journey.js");
  if (engine === "m54") load("app-m5/js/adapt.js");
  WP.Mem.migrate(data.items);
  return { WP, data, C, tick: ms => { clock += ms; }, now: () => clock, rand };
}

function run(o) {
  const W = world(o.engine, o.seed), { WP, data, C } = W, S = WP.Sched, M = WP.Mem, items = data.items, Ad = WP.Adapt;
  if (o.focus) data.profile.focus = o.focus;
  const f = { base: r => r, mild: r => Math.sqrt(r), harsh: r => Math.pow(r, 1.3) }[o.forget || "base"];
  const pace = o.pace || .25;
  const pRecall = (st, t, A) => Math.pow(A, f(Math.max(1, (t - (st.last || st.first)) / DAY) / Math.max(1, st.ivl)));
  const out = { reviews: 0, ok: 0, fresh: 0, minutes: [], urgent: [], played: 0, maxMin: 0, newByTrack: {} };
  const lvlOf = st => st && st.s !== "new" && st.ivl >= 21;

  function playSession(t, minutes, mode, A) {
    // one session: plan, answer, grade (as app.js finish does), log
    let used = 0, n = 0, rv = 0, ok = 0, nw = 0;
    const res = {};
    const chunk = (pl) => {
      M.sessionBuilds = 0; let prev = null;
      for (const id of pl.reviews) {
        if (used >= minutes && mode !== "short" && mode !== "normal" && o.engine === "m54") break;
        const st = items[id], task = { kind: "review", id }, ty = WP.Ex.choose(task, st, prev); prev = ty;
        const good = W.rand() < pRecall(st, t, A), L = M.levels(st);
        if (ty === "build") M.record(st, "asm", good); else if (task.think) M.record(st, "rcl", good); else M.record(st, "rec", good);
        res[id] = { kind: "review", ok: good, think: task.think || ty === "build" || L.rcl || L.asm, missKind: ty === "build" ? "asm" : "rec" };
        n += good ? 1 : 2; rv++; if (good) ok++; used += (good ? 1 : 2) * pace;
      }
      for (const id of pl.fresh) { res[id] = { kind: "new", ok: W.rand() < .9 }; n += 4; nw++; used += 4 * pace; const tr = Ad ? Ad.track(C.chapterOf[id]) : "-"; out.newByTrack[tr] = (out.newByTrack[tr] || 0) + 1; }
    };
    if (o.engine === "m54") {
      let pl = S.plan(items, t, { mode });
      chunk(pl);
      if (mode === "free") { let guard = 0; while (used < minutes && guard++ < 12) { const nx = Ad.refill(items, t, Object.keys(res)); if (!nx) break; chunk(nx); } }
    } else {
      // M5.3: rounds of up to 12 reviews; she keeps playing rounds while she has time
      let guard = 0; do { const pl = S.plan(items, t, {}); if (!pl.reviews.length && !pl.fresh.length) break; const skip = pl.reviews.filter(id => res[id]); pl.reviews = pl.reviews.filter(id => !res[id]); pl.fresh = pl.fresh.filter(id => !res[id]); chunk(pl); for (const id in res) { const r = res[id]; if (r.graded) continue; r.graded = 1; gradeOne(id, r, t); } } while (used < minutes && guard++ < 8);
    }
    for (const id in res) { const r = res[id]; if (!r.graded) gradeOne(id, r, t); }
    if (Ad) Ad.log(data.profile, { t, ms: used * 60000, n, rv, ok, nw, mode });
    out.reviews += rv; out.ok += ok; out.fresh += nw;
    return used;
  }
  function gradeOne(id, r, t) {
    const prev = items[id];
    let result;
    if (r.kind === "new") result = r.ok ? "learned" : "notyet";
    else result = r.ok ? (r.think ? "good" : "recog") : "fail";
    const ns = S.grade(Object.assign(S.fresh(), prev || {}), result, t, { kind: r.missKind });
    if (prev && prev.ev) ns.ev = prev.ev; if (!ns.ev && result === "learned") { M.ev(ns); M.record(ns, "rec", true); }
    items[id] = ns; r.graded = 1;
  }

  const t0 = W.now();
  for (let d = 0; d < DAYS; d++) {
    const t = t0 + d * DAY;
    const plan = o.behaviour(d, W.rand);                 // { minutes, mode } or null (skipped day)
    const A = o.acc(d);
    const risky = Object.keys(items).filter(id => C.byId[id] && S.isDue(items[id], t) && ((t - items[id].last) / DAY / Math.max(1, items[id].ivl)) >= 1.5).length;
    out.urgent.push(risky);
    if (!plan) { out.minutes.push(0); continue; }
    out.played++;
    let m = 0, k = 0;
    // a "free" long day in M5.4 is one free session; a short/normal day is one session of that mode
    m += playSession(t + 3600000 * 9, plan.minutes, plan.mode, A);
    out.minutes.push(m); out.maxMin = Math.max(out.maxMin, m);
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const active = Object.values(items).filter(st => st && st.s !== "new").length;
  const stable = Object.values(items).filter(lvlOf).length;
  const playedMin = out.minutes.filter(x => x > 0);
  const lastU = out.urgent.slice(-30);
  return { stable, active, newPerPlayedDay: out.fresh / Math.max(1, out.played), success: out.ok / Math.max(1, out.reviews), minPerPlayedDay: avg(playedMin), maxMin: out.maxMin, urgentEnd: avg(lastU), urgentMax: Math.max(...out.urgent), urgentSeries: out.urgent, newByTrack: out.newByTrack };
}

// ---------- usage patterns ----------
const B = {
  regular: () => ({ minutes: 5, mode: "short" }),
  skips: (d, r) => r() < .3 ? null : { minutes: 5, mode: "short" },
  irregular: (d, r) => { const w = d % 7; if (w === 5) return { minutes: 22, mode: "free" }; if (w === 6) return r() < .5 ? null : { minutes: 10, mode: "normal" }; return r() < .2 ? null : { minutes: 5, mode: "short" }; },
  weekOff: d => d >= 60 && d < 67 ? null : { minutes: 5, mode: "short" },
  mixed: (d, r) => r() < .2 ? { minutes: 25, mode: "free" } : { minutes: 5, mode: "short" },
  normal10: () => ({ minutes: 10, mode: "normal" })
};
const ACC = { steady: () => .85, drift: d => d < 40 ? .9 : d < 80 ? .75 : .88, high: () => .92, low: () => .75 };
const scen = [
  ["כל יום, סבב קצר", B.regular, ACC.steady],
  ["כל יום, סבב רגיל", B.normal10, ACC.steady],
  ["מדלגת על כ-30% מהימים", B.skips, ACC.steady],
  ["שבוע לא קבוע", B.irregular, ACC.steady],
  ["שבוע הפסקה (ימים 60-66)", B.weekOff, ACC.steady],
  ["קצרים + ימים ארוכים", B.mixed, ACC.steady],
  ["הצלחה משתנה 90→75→88%", B.regular, ACC.drift],
  ["העדפה לפרק שיחה (מיקוד)", B.regular, ACC.steady, "c10"]
];
const avgRuns = (o) => { const rs = [11, 23, 37].map(seed => run(Object.assign({ seed }, o))); const m = k => rs.reduce((a, r) => a + r[k], 0) / rs.length; return { stable: m("stable"), active: m("active"), nw: m("newPerPlayedDay"), succ: m("success"), min: m("minPerPlayedDay"), maxMin: Math.max(...rs.map(r => r.maxMin)), uEnd: m("urgentEnd"), uMax: Math.max(...rs.map(r => r.urgentMax)), series: rs[0].urgentSeries, tracks: rs[0].newByTrack }; };
const rows = [];
for (const [name, beh, acc, focus] of scen) {
  const a = avgRuns({ engine: "m53", behaviour: beh, acc, focus }), b = avgRuns({ engine: "m54", behaviour: beh, acc, focus });
  rows.push({ name, a, b });
}
const fmt = (x, d) => x.toFixed(d === undefined ? 0 : d);
console.log("\n== Usage scenarios, " + DAYS + " days, mean of 3 runs (M5.3 → M5.4) ==");
console.log(["scenario", "stable 21d+", "success", "new/played day", "min/played day", "max min", "at-risk last 30d", "at-risk max"].join(" | "));
rows.forEach(({ name, a, b }) => console.log([name, fmt(a.stable) + "→" + fmt(b.stable), fmt(a.succ * 100) + "%→" + fmt(b.succ * 100) + "%", fmt(a.nw, 1) + "→" + fmt(b.nw, 1), fmt(a.min, 1) + "→" + fmt(b.min, 1), fmt(a.maxMin) + "→" + fmt(b.maxMin), fmt(a.uEnd) + "→" + fmt(b.uEnd), fmt(a.uMax) + "→" + fmt(b.uMax)].join(" | ")));
const wk = rows.find(r => r.name.startsWith("שבוע הפסקה"));
console.log("\nweek off, words at risk per day (M5.4), days 58-80: " + wk.b.series.slice(58, 81).join(" "));
console.log("week off, words at risk per day (M5.3), days 58-80: " + wk.a.series.slice(58, 81).join(" "));
console.log("\nnew words by track, regular short (M5.4): " + JSON.stringify(rows[0].b.tracks));
console.log("new words by track, focus on conversation (M5.4): " + JSON.stringify(rows[7].b.tracks));

// ---------- sensitivity to the model's own assumptions ----------
console.log("\n== Sensitivity (regular short, and week off), M5.3 → M5.4 ==");
for (const forget of ["mild", "base", "harsh"]) for (const pace of [1 / 6, .25, 1 / 3]) {
  const a = avgRuns({ engine: "m53", behaviour: B.regular, acc: ACC.steady, forget, pace }), b = avgRuns({ engine: "m54", behaviour: B.regular, acc: ACC.steady, forget, pace });
  const c = avgRuns({ engine: "m53", behaviour: B.weekOff, acc: ACC.steady, forget, pace }), e = avgRuns({ engine: "m54", behaviour: B.weekOff, acc: ACC.steady, forget, pace });
  console.log(["forget " + forget + ", " + Math.round(pace * 60) + "s/question", "stable " + fmt(a.stable) + "→" + fmt(b.stable), "success " + fmt(a.succ * 100) + "%→" + fmt(b.succ * 100) + "%", "min " + fmt(a.min, 1) + "→" + fmt(b.min, 1), "week-off stable " + fmt(c.stable) + "→" + fmt(e.stable), "week-off at-risk max " + fmt(c.uMax) + "→" + fmt(e.uMax)].join(" | "));
}
