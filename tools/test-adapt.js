// Unit tests for app-m5/js/adapt.js (M5.4): misses by kind and history, spread, risk order, pacing from the trend,
// session budgets, recovery after a break, chapter recommendation, free-play refill, rollback safety.
// Run: node tools/test-adapt.js
const path = require("path"), fs = require("fs"), root = path.join(__dirname, "..");
const DAY = 86400000;
let clock = Date.UTC(2026, 10, 27, 9);
global.window = { WP: {} }; const WP = global.window.WP;
const load = f => eval(fs.readFileSync(path.join(root, f), "utf8").replace("(window.WP = window.WP || {})", "(WP)"));
WP.Store = { now: () => clock, dayKey: t => new Date(t).toISOString().slice(0, 10), data: { items: {}, profile: {} } };
// a small course: business c1 (B1), daily c2 (B2), shows c4 (B2), phrases c10 (B2); 8 items each
const mk = (ch, n, lvl) => [...Array(n)].map((_, i) => ({ id: ch + "i" + i, en: "w " + ch + i, level: lvl, domains: ["daily"], examples: [{ s: "a {x} b" }, { s: "c {x} d" }, { s: "e {x} f" }], distractors: [{ t: "p" }, { t: "q" }] }));
const items = [].concat(mk("c1", 8, "B1"), mk("c2", 8, "B2"), mk("c4", 8, "B2"), mk("c10", 8, "B2"));
WP.Content = { items, byId: Object.fromEntries(items.map(i => [i.id, i])), chapterOf: {}, stages: [], course: { worlds: [{ chapters: [{ id: "c1" }, { id: "c2" }, { id: "c4" }] }, { chapters: [{ id: "c10" }] }] } };
WP.Content.chapters = () => [{ id: "c1" }, { id: "c2" }, { id: "c4" }, { id: "c10" }];
["c1", "c2", "c4", "c10"].forEach(ch => { WP.Content.stages.push({ id: ch + "s1", chapter: ch, inChapter: 0, items: items.filter(i => i.id.startsWith(ch + "i")).map(i => i.id) }); });
items.forEach(i => { WP.Content.chapterOf[i.id] = i.id.split("i")[0]; });
load("app/js/scheduler.js");
WP.Ex = { capable: () => ["listen", "recall", "pick", "reverse", "gap"], choose: () => "pick", example: it => it.examples[0] };
const S = WP.Sched, grade0 = S.grade, unlocked0 = S.unlocked;
load("app-m5/js/memory.js"); load("app-m5/js/journey.js");
S.unlocked = () => ["c1s1", "c2s1", "c4s1", "c10s1"];          // all open for these tests
load("app-m5/js/adapt.js");
const A = WP.Adapt, P = A.P, St = WP.Store;
let pass = 0, fail = 0; const t = (name, c) => { if (c) pass++; else { fail++; console.log("FAIL:", name); } };
const stable = (ivl, mh) => ({ s: "review", ivl, ease: 2.3, reps: 5, lapses: 0, last: clock - ivl * DAY, first: clock - 60 * DAY, due: clock, mh: mh || [1, 1, 1], tr: {} });

// 1. misses: by kind and by history
P.fuzz = 0;
let x = S.grade(stable(20), "fail", clock, { kind: "rec" });
t("single wrong choice on a stable word keeps 40% of the interval", x.s === "review" && x.ivl === 8 && x.lapses === 1);
x = S.grade(stable(20), "fail", clock, { kind: "asm" });
t("a failed build keeps 75% and is not a lapse", x.ivl === 15 && x.lapses === 0);
x = S.grade(stable(20), "fail", clock, { kind: "self" });
t("a silent-recall 'did not know' keeps 60%", x.ivl === 12);
x = S.grade(stable(20, [1, 0, 1]), "fail", clock, { kind: "rec" });
t("a second miss within the last reviews relearns the word", x.s === "learning" && x.ivl === 0);
x = S.grade(stable(2), "fail", clock, { kind: "rec" });
t("a miss on a young word relearns it as before", x.s === "learning");
t("history is kept short", S.grade(stable(5, [1, 1, 1]), "good", clock).mh.length === 4 && S.grade(stable(5, [1, 1, 1, 1]), "good", clock).mh.length === 4);
P.lapse.rec = .5; t("the 40% is a parameter", S.grade(stable(20), "fail", clock, { kind: "rec" }).ivl === 10); P.lapse.rec = .4;

// 2. spread
P.fuzz = .08; const ivls = new Set(); for (let i = 0; i < 40; i++) ivls.add(S.grade(stable(20), "good", clock).ivl);
t("intervals of 4+ days spread a little", ivls.size > 1 && [...ivls].every(v => v >= 41 && v <= 51));
t("short intervals are not spread", S.grade(stable(1), "good", clock).ivl === Math.max(2, Math.round(2.3)));

// 3. risk order: a young word two days late comes before an old word one day late
const its = St.data.items = {};
its.c1i0 = Object.assign(stable(1), { last: clock - 3 * DAY, due: clock - 2 * DAY });
its.c1i1 = Object.assign(stable(30), { last: clock - 31 * DAY, due: clock - 1 * DAY - 3600000 * 5 });
t("risk order puts the word closer to forgetting first", A.dueList(its, clock)[0] === "c1i0");

// 4. pacing from a trend, never a single session
St.data.profile = { tlog: [] };
const logDay = (dOff, n, rv, ok, ms) => St.data.profile.tlog.push({ t: clock - dOff * DAY, ms: ms || n * 15000, n, rv, ok, nw: 2 });
logDay(1, 30, 20, 4);                       // one bad session
let d = A.day(its, clock);
t("one session is not a trend", d.succ === null && d.kind !== "recover");
for (let i = 2; i < 8; i++) logDay(i, 30, 20, 12);   // 60% over many sessions
d = A.day(its, clock);
t("a low trend makes it a recover day with no new words", d.kind === "recover" && d.newTarget === 0);
St.data.profile.tlog = []; for (let i = 1; i < 8; i++) logDay(i, 30, 20, 19);   // 95%
d = A.day(its, clock);
t("a high trend with a healthy queue makes it a challenge day", d.kind === "challenge" && d.newTarget >= 3);
P.succHigh = .97; d = A.day(its, clock); t("the 90% threshold is a parameter", d.kind !== "challenge"); P.succHigh = .9;
St.data.profile.tlog = []; for (let i = 1; i < 8; i++) logDay(i, 30, 20, 17); logDay(0.1, 120, 80, 68);
d = A.day(its, clock);
t("after an unusually long day the next is light", d.kind === "light" && d.newTarget <= 1);

// 5. budgets: short vs normal, reviews keep their slots
St.data.profile.tlog = []; for (let i = 1; i < 8; i++) logDay(i, 30, 20, 17);
const many = St.data.items = {}; items.slice(0, 24).forEach((it, i) => { many[it.id] = Object.assign(stable(2), { last: clock - 3 * DAY, due: clock - DAY }); });
let pl = S.plan(many, clock, { mode: "short" });
t("a short session stays near 20 slots", pl.reviews.length + pl.fresh.length * P.newCost <= 20);
t("new words never push out reviews at risk", pl.fresh.length === 0 && pl.reviews.length === 20);
pl = S.plan(many, clock, { mode: "normal" });
t("a normal session takes more", pl.reviews.length === 24);
const few = St.data.items = {}; items.slice(0, 3).forEach(it => { few[it.id] = Object.assign(stable(2), { last: clock - 2 * DAY, due: clock - 1000 }); });
pl = S.plan(few, clock, { mode: "short" });
t("with a light queue new words fill the rest", pl.reviews.length === 3 && pl.fresh.length >= 1);

// 6. return after a week away: recover, gently
St.data.profile.tlog = []; for (let i = 8; i < 15; i++) logDay(i, 30, 20, 17);
const back = St.data.items = {}; items.slice(0, 30).forEach((it, i) => { back[it.id] = Object.assign(stable(i < 20 ? 1 : 10), { last: clock - 8 * DAY, due: clock - 7 * DAY }); });
d = A.day(back, clock);
t("after a week away it is a recovery day, no new words", d.kind === "recover" && d.why === "back" && d.newTarget === 0);
pl = S.plan(back, clock, { mode: "short" });
t("the first reviews back are the most at risk", A.risk(back[pl.reviews[0]], clock) >= A.risk(back[pl.reviews[pl.reviews.length - 1]], clock) && pl.reviews.length === 20);

// 7. chapter recommendation: balance tracks, the hand-picked chapter wins
St.data.profile = { tlog: [] };
const met = St.data.items = {}; WP.Content.stages[0].items.slice(0, 6).forEach(id => { met[id] = Object.assign(stable(3), { first: clock - 2 * DAY }); });
let r = A.recommend(met, clock);
t("after a lot of business, the next new words come from another track", r && A.track(r.chapter) !== "business");
St.data.profile.focus = "c1";
pl = S.plan(met, clock, { mode: "short" });
t("a chapter she picked always wins", pl.fresh.length && pl.fresh.every(id => WP.Content.chapterOf[id] === "c1"));
delete St.data.profile.focus;

// 8. free play refills without repeating, and marks words past the recommendation
const fp = St.data.items = {};
const r1 = A.refill(fp, clock, []);
t("free play starts with new words when nothing is due", r1 && r1.fresh.length > 0);
const r2 = A.refill(fp, clock, r1.fresh.concat(items.slice(0, 20).map(i => i.id)));
t("the next chunk never repeats the session", r2 && r2.fresh.every(id => r1.fresh.indexOf(id) === -1));

// 9. rollback: the M5.3 scheduler accepts words graded by M5.4
const v = S.grade(stable(20), "fail", clock, { kind: "rec" });
const g = grade0(Object.assign({}, v), "good", clock);
t("the previous engine handles the new fields", g.ivl >= 1 && g.mh && g.slip === "rec");

// 10. reward facts
const before = { a: stable(5), b: Object.assign(stable(3), { mh: [1, 0] }) }, after = { a: Object.assign(stable(8)), b: Object.assign(stable(4), { mh: [1, 0, 1] }) };
const gn = A.gains(before, after);
t("words crossing a week count as stronger; a miss then a success counts as back", gn.stronger.indexOf("a") !== -1 && gn.back.indexOf("b") !== -1);
const sx = {}; t("a sentence seen for the first time is new, the second time not", A.seeSentence(sx, 2) === true && A.seeSentence(sx, 2) === false);

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
