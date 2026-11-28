/* WORDPLAY adaptive learning (M5.4). Loaded after memory.js and journey.js. Additive data only:
     profile.tlog  per-session log {t, ms, n, rv, ok, nw, mode}  (time actually played, measured)
     profile.mode  last chosen session length ("short" | "normal" | "free")
     st.mh         last outcomes of a word's reviews (1 ok, 0 miss), for telling a single slip from repeated failure
     st.xs         example sentences of a word already seen (bit mask), for "new context" moments
   Removing this file returns the app to the M5.3 engine; the extra fields are ignored there.

   What changes:
   1. Reviews are chosen by risk of forgetting (time since last review / interval), not by the oldest due date.
   2. Intervals of 4+ days get a small spread so words learned together stop returning as one block.
   3. A miss is handled by its kind and by history: a single slip on a stable word shortens its interval;
      repeated misses (or a miss on a young word) relearn it as before. A wrong choice among options weighs most,
      a failed build least (the word may still be recognized).
   4. New words per day follow the trend of several sessions: the coming week's review load against the time
      she actually plays, and first-try success. Light and challenge days come from performance, not a calendar.
   5. A session is a budget of question slots (short ~5 min, normal ~10 min, free = refilled until she stops).
      Reviews at risk always take their slots first; new words fill only what is left.
   6. New words come from a recommended chapter, balancing business, everyday talk, natural phrases and shows.
      A chapter she picks by hand (profile.focus) always wins.
   Every threshold below is a parameter (WP.Adapt.P), not a rule. */
(function (WP) {
  "use strict";
  const S = WP.Sched, A = WP.Adapt = {}, DAY = 86400000;
  const P = A.P = {
    stableIvl: 3,                 // days: from here a single miss does not reset the word
    lapse: { rec: .4, self: .6, asm: .75 },   // share of the interval kept after a single slip, by kind of miss
    lapseEase: { rec: .15, self: .05, asm: 0 },
    repeatMiss: 2,                // misses within the last 4 reviews that count as repeated failure (full relearn)
    fuzz: .08, fuzzFrom: 4,       // +-8% on intervals of 4+ days
    succLow: .75, succMid: .85, succHigh: .9,   // first-try review success over the recent trend
    trendSessions: 6, trendDays: 10, trendMin: 15, trendMinSessions: 3,   // the trend: last 6 sessions or 10 days, at least 15 reviews
    slot: .25, newCost: 4,        // minutes per question (estimate, replaced by her measured pace), slots per new word
    budget: { short: 20, normal: 40, free: 20 },
    recoverLoad: 1, backDays: 5,       // recover when the words at risk exceed a day's capacity, or half of it after 5+ days away
    loadMargin: 1.3, maxNew: 6, maxReviewsRound: 30,
    tracks: { business: .3, daily: .3, phrases: .2, shows: .2 }
  };
  const now = () => WP.Store.now(), prof = () => WP.Store.data.profile;
  const dayKey = t => WP.Store.dayKey(t);

  /* ---------- 1. risk of forgetting ---------- */
  A.risk = (st, t) => st && st.s !== "new" ? ((t || now()) - (st.last || st.first || 0)) / DAY / Math.max(1, st.ivl || 0) : 0;

  /* ---------- 2 + 3. scheduler: miss by kind and history, small spread ---------- */
  const grade0 = S.grade;
  S.grade = function (st, result, t, o) {
    o = o || {};
    const prevIvl = (st && st.ivl) || 0, mh = ((st && st.mh) || []).slice(-3);
    let x;
    if (result === "fail" && st && st.s === "review" && prevIvl >= P.stableIvl && mh.filter(v => v === 0).length + 1 < P.repeatMiss) {
      const kind = P.lapse[o.kind] !== undefined ? o.kind : "rec";
      x = Object.assign(S.fresh(), st); x.reps++; x.last = t; x.upd = t; x.s = "review";
      if (kind === "rec") x.lapses = (x.lapses || 0) + 1;
      x.ivl = Math.max(1, Math.round(prevIvl * P.lapse[kind])); x.ease = Math.max(1.3, x.ease - P.lapseEase[kind]);
      x.due = t + x.ivl * DAY - 2 * 3600000; x.slip = kind;
    } else x = grade0(st, result, t);
    if (result === "good" || result === "recog" || result === "partial" || result === "fail") x.mh = mh.concat([result === "fail" ? 0 : 1]);
    if (P.fuzz && x.ivl >= P.fuzzFrom && (result === "good" || result === "recog")) { const f = Math.round(x.ivl * (Math.random() * 2 - 1) * P.fuzz); x.ivl += f; x.due += f * DAY; }
    return x;
  };

  /* ---------- 4. pace from the trend ---------- */
  A.log = function (p, e) { p.tlog = (p.tlog || []).concat([e]).slice(-80); };
  A.trend = function (p, t) {
    t = t || now(); const log = (p.tlog || []).filter(e => e.t <= t);
    const recent = log.filter(e => e.t > t - P.trendDays * DAY), take = recent.length >= P.trendSessions ? recent : log.slice(-P.trendSessions);
    const rv = take.reduce((a, e) => a + (e.rv || 0), 0), ok = take.reduce((a, e) => a + (e.ok || 0), 0);
    const days = new Set(log.filter(e => e.t > t - 14 * DAY).map(e => dayKey(e.t)));
    const q14 = log.filter(e => e.t > t - 14 * DAY).reduce((a, e) => a + (e.n || 0), 0);
    const ms14 = log.filter(e => e.t > t - 14 * DAY).reduce((a, e) => a + (e.ms || 0), 0);
    const last = log.reduce((m, e) => Math.max(m, e.t), 0);
    return {
      sessions: take.length, reviews: rv, succ: rv >= P.trendMin && take.length >= P.trendMinSessions ? ok / rv : null,
      activeDays: days.size, qPerActiveDay: days.size ? q14 / days.size : 0,
      // what she actually plays per calendar day, averaged over active days and weighted by how often she comes
      qPerDay: days.size ? q14 / days.size * Math.max(.4, Math.min(1, days.size / Math.min(14, Math.max(1, (t - (log[0] ? log[0].t : t)) / DAY + 1)))) : 0,
      pace: q14 ? ms14 / 60000 / q14 : null,       // measured minutes per question
      gapDays: last ? Math.floor((t - last) / DAY) : null,
      lastDay: log.filter(e => last && dayKey(e.t) === dayKey(last)).reduce((a, e) => a + (e.n || 0), 0)
    };
  };
  A.dueList = function (items, t) {
    return Object.keys(items).filter(id => WP.Content.byId[id] && S.isDue(items[id], t)).sort((a, b) => A.risk(items[b], t) - A.risk(items[a], t));
  };
  A.weekLoad = (items, t) => Object.keys(items).filter(id => WP.Content.byId[id] && items[id] && items[id].s !== "new" && items[id].due <= t + 7 * DAY).length / 7;
  A.newToday = function (items, t) { const k = dayKey(t); return Object.values(items).filter(st => st && st.first && dayKey(st.first) === k).length; };

  /* the kind of day, from performance: recover / light / steady / challenge */
  A.day = function (items, t) {
    t = t || now(); const p = prof(), tr = A.trend(p, t), due = A.dueList(items, t);
    const cap = Math.max(tr.qPerDay || 0, P.budget.short);                 // never plan below one short session
    const urgent = due.filter(id => A.risk(items[id], t) >= 1.5).length;
    const succ = tr.succ, week = A.weekLoad(items, t);
    let kind = "steady", why = "";
    if (succ !== null && succ < P.succLow) { kind = "recover"; why = "succ"; }
    else if (urgent > cap * P.recoverLoad || (tr.gapDays >= P.backDays && urgent > cap / 2)) { kind = "recover"; why = tr.gapDays >= 3 ? "back" : "load"; }
    else if (tr.gapDays >= 3) { kind = "light"; why = "back"; }
    else if (tr.qPerActiveDay && tr.lastDay > tr.qPerActiveDay * 1.6) { kind = "light"; why = "long"; }
    else if (succ !== null && succ >= P.succHigh && tr.sessions >= 3 && due.length <= cap / 2) { kind = "challenge"; why = "succ"; }
    let n = Math.floor((cap - week * P.loadMargin) / P.newCost);
    if (succ !== null && succ < P.succMid) n = Math.min(n, 2);
    if (kind === "recover") n = 0; else if (kind === "light") n = Math.min(n, 1); else if (kind === "challenge") n += 2;
    if (kind !== "recover" && due.length <= cap && (succ === null || succ >= .8)) n = Math.max(n, 1);   // never stall without a reason
    n = Math.max(0, Math.min(P.maxNew, n));
    const left = Math.max(0, n - A.newToday(items, t));
    return { kind, why, newTarget: n, newLeft: left, due: due.length, urgent, cap: Math.round(cap), week: +week.toFixed(1), succ, trend: tr, done: urgent === 0 && left === 0 };
  };

  /* ---------- 6. chapter recommendation ---------- */
  const TRACK = { c1: "business", c2: "daily", c3: "business", c4: "shows", c5: "daily", c6: "daily", c7: "business", c8: "business", c9: "daily", c10: "phrases", c11: "business", c12: "business", c13: "daily", c14: "daily", c15: "phrases", c16: "shows", c17: "shows" };
  A.track = ch => (WP.Content.chapters().find(c => c.id === ch) || {}).track || TRACK[ch] || "daily";
  A.recommend = function (items, t, skip) {
    t = t || now();
    const open = S.unlocked(items), C = WP.Content;
    const pools = {};
    C.stages.filter(s => open.indexOf(s.id) !== -1).forEach(s => s.items.forEach(id => { if ((!items[id] || items[id].s === "new") && !(skip && skip[id])) (pools[s.chapter] = pools[s.chapter] || []).push(id); }));
    const chs = Object.keys(pools); if (!chs.length) return null;
    // what she met in the last 21 days, by track
    const met = { business: 0, daily: 0, phrases: 0, shows: 0 }; let total = 0;
    Object.keys(items).forEach(id => { const st = items[id]; if (st && st.first && st.first > t - 21 * DAY && C.chapterOf[id]) { met[A.track(C.chapterOf[id])]++; total++; } });
    const lastCh = Object.keys(items).filter(id => items[id] && items[id].first).sort((a, b) => items[b].first - items[a].first).slice(0, 12).map(id => C.chapterOf[id]);
    const succ = A.trend(prof(), t).succ;
    const lvl = { A2: 1, B1: 2, B2: 3, C1: 4 }, want = succ === null ? 2.6 : succ >= P.succHigh ? 3.2 : succ >= P.succMid ? 2.8 : 2.3;
    const score = ch => {
      const tr = A.track(ch), share = total ? met[tr] / total : 0;
      const deficit = (P.tracks[tr] || .2) - share;                       // balance between the four tracks
      const avgL = pools[ch].slice(0, 8).reduce((a, id) => a + (lvl[(C.byId[id] || {}).level] || 2.5), 0) / Math.min(8, pools[ch].length);
      const fit = -Math.abs(avgL - want) * .15;                            // level near what she handles now
      const run = lastCh.slice(0, 8).filter(c => c === ch).length >= 7 ? -.25 : 0;   // not the same chapter for too long
      const cont = lastCh[0] === ch ? .08 : 0;                             // but finish what was started when close
      return deficit + fit + run + cont;
    };
    chs.sort((a, b) => score(b) - score(a));
    const ch = chs[0], why = A.track(ch);
    return { chapter: ch, track: why, pool: pools[ch], ranked: chs };
  };
  A.chapterNote = { business: "אנגלית לעבודה", daily: "שיחות יום-יום", phrases: "ביטויים טבעיים", shows: "אנגלית של סדרות" };

  /* ---------- 5. planning a session ---------- */
  const plan0 = S.plan;
  S.plan = function (items, t, opts) {
    const pl = planM54(items, t, opts);
    // free play never ends empty-handed: past today's recommendation it offers new words, and says so
    if (pl && pl.mode === "free" && !pl.reviews.length && !pl.fresh.length && !(opts && opts.extraNew)) {
      const more = planM54(items, t, Object.assign({}, opts, { extraNew: true })); more.beyond = more.fresh.length > 0;
      if (!more.fresh.length) A.practice(items, t, more, opts && opts.skip);
      return more;
    }
    return pl;
  };
  function planM54(items, t, opts) {
    opts = opts || {};
    if (opts.weak) return plan0(items, t, opts);
    const p = prof(), mode = opts.mode || p.mode || "short", d = A.day(items, t);
    const budget = P.budget[mode] || P.budget.short, skip = opts.skip || {};
    const due = A.dueList(items, t).filter(id => !skip[id]);
    // new words: today's recommendation; past it only when asked ("extra"), recommended chapter unless she chose one
    // reviews at risk keep their slots; new words only get what is left of the budget
    const atRisk = due.filter(id => A.risk(items[id], t) >= 1).length;
    const room = Math.floor(Math.max(0, budget - Math.min(atRisk, budget)) / P.newCost);
    const left = Math.max(0, d.newLeft - (opts.newDone || 0));
    let nNew = Math.min(opts.extraNew ? Math.max(left, 3) : left, room);
    let pool = [], rec = null;
    if (p.focus) { const jp = plan0(items, t, Object.assign({}, opts, { extraNew: true })); pool = jp.fresh.concat(WP.Content.stages.filter(s => s.chapter === p.focus).flatMap(s => s.items).filter(id => (!items[id] || items[id].s === "new") && jp.fresh.indexOf(id) === -1)); }
    if (!pool.length) { rec = A.recommend(items, t, skip); pool = rec ? rec.pool : []; }
    pool = pool.filter(id => !skip[id]);
    const fresh = pool.slice(0, Math.max(0, nNew));
    const reviews = due.slice(0, Math.min(P.maxReviewsRound, Math.max(0, budget - fresh.length * P.newCost)));
    const pace = (d.trend.pace && d.trend.pace > .08 && d.trend.pace < 1) ? d.trend.pace : P.slot;
    const slots = reviews.length + fresh.length * P.newCost;
    return { reviews, fresh, dueTotal: due.length, recNew: d.newTarget, poolLeft: Math.max(0, pool.length - fresh.length), minutes: Math.max(1, Math.round(slots * pace * 1.15)), mode, day: d, rec, budget };
  }

  /* free practice when nothing is due and no new word is open: the words closest to their next review.
     It never moves the schedule forward (a correct early answer is not a spaced success); a miss still counts. */
  A.practice = function (items, t, pl, skip) {
    const ids = Object.keys(items).filter(id => WP.Content.byId[id] && items[id] && items[id].s === "review" && !S.isDue(items[id], t) && !(skip && skip[id]))
      .sort((a, b) => A.risk(items[b], t) - A.risk(items[a], t)).slice(0, P.budget.free);
    pl.reviews = ids; pl.practice = ids.slice(); pl.minutes = Math.max(1, Math.round(ids.length * P.slot * 1.15));
    return pl;
  };
  /* free play: the next chunk after the queue runs out, never repeating what this session already had */
  A.refill = function (items, t, seen) {
    const skip = {}; (seen || []).forEach(id => { skip[id] = 1; });
    const d = A.day(items, t), newDone = (seen || []).filter(id => !items[id] || items[id].s === "new").length;
    let pl = planM54(items, t, { mode: "free", skip, newDone });
    let beyond = false;
    if (!pl.reviews.length && !pl.fresh.length) { pl = planM54(items, t, { mode: "free", skip, newDone, extraNew: true }); beyond = pl.fresh.length > 0 && d.newLeft - newDone <= 0; }
    if (!pl.reviews.length && !pl.fresh.length) A.practice(items, t, pl, skip);
    return (pl.reviews.length || pl.fresh.length) ? Object.assign(pl, { beyond }) : null;
  };

  /* what one extra new word costs in the coming week (the review schedule of a new word in its first week) */
  A.costPerNew = () => 3;

  /* ---------- end-of-session facts for the reward (all measured) ---------- */
  A.gains = function (before, items) {
    const out = { stronger: [], back: [], contexts: 0 };
    Object.keys(before).forEach(id => {
      const b = before[id], a = items[id]; if (!a || !b) return;
      if ((b.ivl || 0) < 7 && a.ivl >= 7 || (b.ivl || 0) < 21 && a.ivl >= 21) out.stronger.push(id);
      if (b.slip || (b.mh && b.mh[b.mh.length - 1] === 0) || b.s === "learning" && (b.lapses || 0) > 0) { if (a.mh && a.mh[a.mh.length - 1] === 1 && a.s === "review") out.back.push(id); }
    });
    return out;
  };
  A.seeSentence = function (st, k) { const m = 1 << k, isNew = !((st.xs || 0) & m); st.xs = (st.xs || 0) | m; return isNew; };
})(window.WP = window.WP || {});
