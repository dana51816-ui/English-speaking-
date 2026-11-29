/* WORDPLAY app shell: home (hero, today, trophies, journey map), session, end of session, settings. */
(function (WP) {
  "use strict";
  const U = WP.UI, S = WP.Sched, St = WP.Store;
  const A = WP.App = {};
  const root = () => document.getElementById("app");
  let screen = "home", before = null;

  const ACH = [
    { id: "first", t: "הצגת בכורה", d: "סשן ראשון" },
    { id: "ten", t: "10 בזיכרון", d: "10 מילים שנשלפו" },
    { id: "thirty", t: "30 בזיכרון", d: "30 מילים שנשלפו" },
    { id: "fifty", t: "50 בזיכרון", d: "50 מילים שנשלפו" },
    { id: "hundred", t: "100 בזיכרון", d: "100 מילים שנשלפו" },
    { id: "stage", t: "שלב חדש", d: "נפתח שלב במסע" },
    { id: "chapter", t: "פרק שלם", d: "כל מילות פרק נשלפו" },
    { id: "comeback", t: "חזרה מנצחת", d: "זכרת מילה אחרי יום ויותר" },
    { id: "veteran", t: "זיכרון ארוך", d: "מילה יציבה 3+ ימים" },
    { id: "perfect", t: "הצגה מושלמת", d: "סשן בלי טעות בניסיון ראשון" },
    { id: "combo10", t: "רצף 10", d: "10 תשובות נכונות ברצף" },
    { id: "days3", t: "שלושה ימים", d: "למדת ב-3 ימים שונים" },
    { id: "days7", t: "שבוע שלם", d: "למדת ב-7 ימים שונים" },
    { id: "allgames", t: "כל המשחקים", d: "שיחקת בכל סוגי התרגילים" }
  ];
  const ACHMAP = Object.fromEntries(ACH.map(a => [a.id, a]));
  const ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';

  /* Daily missions: three per day, chosen by date, each rewards stars. Stars come only from correct answers and missions. */
  const QUESTS = [
    { id: "session", t: "לסיים סבב אחד", n: 1, f: s => 1 },
    { id: "streak5", t: "רצף של 5 תשובות נכונות", n: 5, f: s => s.best },
    { id: "listen4", t: "4 תשובות נכונות בשמיעה", n: 4, f: s => s.stats.ok.listen || 0 },
    { id: "new4", t: "להכיר 4 מילים חדשות", n: 4, f: s => s.stats.newSeen },
    { id: "review6", t: "6 חזרות מוצלחות", n: 6, f: s => s.stats.reviewGood },
    { id: "match", t: "התאמה בלי אף טעות", n: 1, f: s => s.stats.matchPerfect },
    { id: "gap4", t: "4 משפטים מושלמים", n: 4, f: s => s.stats.ok.gap || 0 },
    { id: "recall3", t: "3 שליפות שקטות מוצלחות", n: 3, f: s => s.stats.ok.recall || 0 },
    { id: "trivia4", t: "4 תשובות טריוויה נכונות", n: 4, f: s => (s.stats.ok.pick || 0) + (s.stats.ok.reverse || 0) }
  ];
  const QMAP = Object.fromEntries(QUESTS.map(q => [q.id, q]));
  function todayQuests() {
    const day = St.dayKey(St.now());
    let q = St.data.profile.quests;
    if (!q || q.day !== day) {
      let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const pool = QUESTS.slice(1), pick = [];
      while (pick.length < 2) { h = (h * 1103515245 + 12345) >>> 0; const c = pool[h % pool.length]; if (pick.indexOf(c) === -1) pick.push(c); }
      q = { day: day, list: [QUESTS[0]].concat(pick).map(x => ({ id: x.id, prog: 0, done: false })), bonus: false };
      St.touchProfile(p => p.quests = q);
    }
    return q;
  }
  const WARDROBE = [
    { id: "beret-gold", t: "ברט זהב", hat: "beret", hatColor: "#F2B33D", cost: 0 },
    { id: "beret-red", t: "ברט אדום", hat: "beret", hatColor: "#E5485A", cost: 30 },
    { id: "beret-teal", t: "ברט טורקיז", hat: "beret", hatColor: "#2EC4B6", cost: 30 },
    { id: "cap-violet", t: "כובע מצחייה", hat: "cap", hatColor: "#8F7CFF", cost: 50 },
    { id: "tophat", t: "צילינדר", hat: "tophat", hatColor: "#22172F", cost: 80 },
    { id: "crown", t: "כתר", hat: "crown", hatColor: "#FFD27A", cost: 150 },
    { id: "scarf-red", t: "צעיף אדום", scarf: "#C8323C", cost: 0 },
    { id: "scarf-pink", t: "צעיף ורוד", scarf: "#E85D9C", cost: 25 },
    { id: "scarf-mint", t: "צעיף מנטה", scarf: "#3DDC97", cost: 25 },
    { id: "scarf-blue", t: "צעיף כחול", scarf: "#5B8CFF", cost: 40 }
  ];

  A.boot = async function () {
    St.loadLocal();
    try { await WP.Content.load(); }
    catch (e) { root().innerHTML = '<div class="fatal"><b>התוכן לא נטען.</b><p>נסי לרענן את הדף. (' + U.esc(e.message) + ')</p></div>'; return; }
    migrateMem();
    U.initVoice();
    WP.Session.bind();
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", e => { if (screen === "session") WP.Session.key(e); else if (e.key === "Enter" && screen === "home") { const b = document.querySelector('[data-act="go"]'); if (b) { e.preventDefault(); b.click(); } } });
    St.onChange(syncBadge);
    applyCalm();
    showHome();
    St.connect().then(ok => { if (ok) migrateMem(); if (ok && screen === "home") showHome(); });
  };

  function applyCalm() { document.body.classList.toggle("calm", !!St.data.profile.settings.calm); }
  function syncBadge() {
    const b = document.getElementById("sync"); if (!b) return;
    const m = St.status.mode;
    if (b.classList.contains("ic6")) { b.dataset.sync = m; return; }
    b.className = "sync " + m;
    b.querySelector("span").textContent = m === "synced" ? "שמור" : m === "connecting" ? "מתחבר" : m === "error" ? "שגיאה" : "במכשיר";
  }

  /* ---------- M4: world lifecycle ---------- */
  let world = null, homeCur = 0, band = null;
  document.addEventListener("wp:progress", e => { if (band) band.progress(e.detail); });
  document.addEventListener("wp:react", e => { if (!band) return; if (e.detail === "cheer" || e.detail === "wow") band.lamp(); band.react(e.detail); });
  function leave() { if (world) { try { world.dispose(); } catch (e) {} world = null; } band = null; closeSheet(); }
  function fracOf(s, items) { return s.items.filter(id => S.level(items[id]) >= 2).length / s.items.length; }
  function streak() {
    const d = St.data.profile.days || {}; let n = 0, t = St.now();
    if (!d[St.dayKey(t)]) t -= 86400000;
    while (d[St.dayKey(t)]) { n++; t -= 86400000; }
    return n;
  }
  function lantern() { const u = S.counts(St.data.items).understood; U.lanternLevel = u >= 5 ? Math.min(1, u / 120) : 0; }
  let seenCh = []; try { seenCh = JSON.parse(localStorage.getItem("wp:seenChapters") || "[]"); } catch (e) {}
  function toast(t) { const o = document.getElementById("toast5"); if (o) o.remove(); const d = document.createElement("div"); d.id = "toast5"; d.className = "toast5"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3600); }
  function litOf(s, items) { return s.items.filter(id => S.level(items[id]) >= 2).length; }
  const ML = st => WP.Mem ? WP.Mem.levels(st) : { rec: S.level(st) >= 2, rcl: S.level(st) >= 3, asm: false, ctx: false };
  const LV = [["rec", "ז", "מזהה"], ["rcl", "ש", "שליפה מדווחת"], ["asm", "ר", "הרכבה"], ["ctx", "ה", "בהקשר"]];
  const tri = st => { const L = ML(st); return '<span class="tri" aria-label="זיהוי, שליפה מדווחת, הרכבה, הקשר">' + LV.map(([k, t]) => '<i class="' + (L[k] ? "on" : "") + '" title="' + t + '">' + t + '</i>').join("") + '</span>'; };
  function recOf(s, items) { return s.items.filter(id => ML(items[id]).rec).length; }
  function rclOf(s, items) { return s.items.filter(id => { const L = ML(items[id]); return L.rcl || L.asm; }).length; }
  function migrateMem() {
    if (!WP.Mem) return;
    if (!St.data.profile.engine) { try { localStorage.setItem("wordplay:v1:pre-engine2", JSON.stringify(St.data)); } catch (e) {} }
    const before = new Set(Object.keys(St.data.items).filter(id => St.data.items[id] && St.data.items[id].ev));
    if (WP.Mem.migrate(St.data.items)) Object.keys(St.data.items).forEach(id => { if (!before.has(id) && St.data.items[id].ev) St.putItem(id, St.data.items[id]); });
    if (!St.data.profile.engine) St.touchProfile(p => p.engine = 2);
    if (WP.Discover && !St.data.profile.found) { const f = {}, st = WP.Discover.state(St.data.items); Object.keys(st).forEach(k => { if (st[k]) f[k] = St.now(); }); St.touchProfile(p => { p.found = f; p.seenFound = St.now(); }); }
    if (WP.Adapt && !St.data.profile.adapt) { try { localStorage.setItem("wordplay:v1:pre-m54", JSON.stringify(St.data)); } catch (e) {} St.touchProfile(p => p.adapt = 1); }
  }
  function currentStage(items, open, prefer) {
    const stages = WP.Content.stages, f = St.data.profile.focus || prefer;
    const inFocus = f ? stages.filter(s => s.chapter === f && open.indexOf(s.id) !== -1 && !S.meets(s, items))[0] : null;
    return inFocus || stages.filter(s => open.indexOf(s.id) !== -1 && !S.meets(s, items))[0] || stages.filter(s => open.indexOf(s.id) !== -1).slice(-1)[0];
  }
  function chapterData(items, open, cur) {
    return WP.Content.chapters().map(ch => {
      const sts = WP.Content.stages.filter(s => s.chapter === ch.id);
      const stages = sts.map(s => ({ id: s.id, title: s.title, open: open.indexOf(s.id) !== -1, done: S.meets(s, items), lit: recOf(s, items), bright: rclOf(s, items) }));
      const dsc = WP.Discover ? Object.assign(WP.Discover.chapterState(ch.id, items), { who: U.castFor(ch.icon)[0], obj: (WP.Discover.OBJ[ch.id] || [0, "coin"])[1] }) : null;
      return { disc: dsc, id: ch.id, icon: ch.icon, title: U.esc(ch.title), open: stages.some(x => x.open), fresh: stages.some(x => x.open) && seenCh.indexOf(ch.id) === -1 && ch.id !== WP.Content.chapters()[0].id, cur: !!(cur && cur.chapter === ch.id), curStage: cur && cur.chapter === ch.id ? cur.inChapter : 0, lit: stages.reduce((n, x) => n + x.lit, 0), stages };
    });
  }
  const MODES = [["short", "5 דק'"], ["normal", "10 דק'"], ["free", "חופשי"]];
  const andJoin = parts => parts.filter(Boolean).reduce((acc, x) => acc ? acc + " ו" + (/^\d/.test(x) ? "-" : "") + x : x, "");
  function dayWords(plan) {
    const d = plan.day, nf = plan.fresh.length, mins = "כ-" + plan.minutes + " דק'";
    const fresh = nf ? (nf === 1 ? "מילה חדשה אחת" : nf + " מילים חדשות") : "";
    if (plan.mode === "free") return { cta: "משחק חופשי", sub: "בלי הגבלת זמן · עוצרים מתי שרוצים" };
    if (!d) return null;
    if (!plan.reviews.length && !plan.fresh.length || d.done && !plan.reviews.length) return { cta: "היום הושלם", sub: "אפשר להמשיך לשחק בחופשי", free: true };
    if (d.kind === "recover") return { cta: d.why === "back" ? "חוזרים בעדינות" : "יום חיזוק", sub: "קודם מה שהכי קרוב להישכח · " + mins };
    if (d.kind === "light") return { cta: "סבב קליל", sub: andJoin([plan.reviews.length ? "חזרות" : "", fresh]) + " · " + mins };
    if (d.kind === "challenge") return { cta: "יום של אתגר", sub: andJoin([fresh, plan.reviews.length ? "חזרות" : ""]) + " · " + mins };
    return { cta: St.data.profile.sessions ? "להמשיך את המסע" : "לצאת לדרך", sub: andJoin([plan.reviews.length ? "חזרות" : "", fresh]) + " · " + mins };
  }
  function greeting(plan) {
    const p = St.data.profile, d = plan.day;
    // a new discovery waiting, or the hour of the day, come before the plan, now and then
    if (Object.values(p.found || {}).some(t => t > (p.seenFound || 0))) return U.line("found");
    const hr = new Date(St.now()).getHours();
    if (p.sessions && d && d.kind === "steady" && Math.random() < .35) return U.line(hr < 11 ? "morning" : hr >= 22 || hr < 5 ? "night" : hr >= 18 ? "evening" : "homeTap");
    if (d && p.sessions) {
      const tail = plan.fresh.length && plan.rec && !p.focus ? " המילים החדשות היום: " + WP.Adapt.chapterNote[plan.rec.track] + "." : "";
      if (!plan.reviews.length && !plan.fresh.length || d.done && !plan.reviews.length) return "היום הושלם. כל סבב נוסף הוא בונוס, בלי חובה.";
      if (d.kind === "recover") return d.why === "back" ? "טוב שחזרת. מתחילים ממה שהכי קרוב להישכח, בלי מילים חדשות היום." : d.why === "succ" ? "היו כמה החלקות בימים האחרונים. היום מחזקים, וזה מה שמחזיר את הביטחון." : "היום מחזקים את מה שכבר שלך. מילים חדשות יחכו לסבב הבא.";
      if (d.kind === "light") return (d.why === "long" ? "אתמול היה יום ארוך. היום סבב קליל." : "כמה ימים לא נפגשנו. סבב קליל כדי לחזור לקצב.") + tail;
      if (d.kind === "challenge") return "את בכושר. היום יש מקום ליותר מילים חדשות." + tail;
      if (!plan.reviews.length && plan.fresh.length) return "אין חזרות שמחכות. זמן מצוין למילים חדשות." + tail;
      if (plan.reviews.length) return "קודם כמה חזרות, ואז נמשיך הלאה." + tail;
    }
    if (!p.sessions) return "ברוכה הבאה לבמה. " + plan.fresh.length + " מילים ראשונות מחכות, כ-" + plan.minutes + " דקות.";
    if (plan.reviews.length >= 6) return plan.reviews.length + " מילים מבקשות חזרה לפני שהן נשכחות. אחריהן, חדשות.";
    if (plan.reviews.length) return "יש " + plan.reviews.length + " חזרות קצרות ו-" + plan.fresh.length + " מילים חדשות. זה הסדר הנכון.";
    if (!plan.fresh.length) return "אין מה לחזור כרגע, והשלב הבא עוד נעול. מחר יחכו לך חזרות.";
    return "אין חזרות שמחכות. זמן מצוין למילים חדשות.";
  }
  function stageState(s, items, open) {
    const lv = s.items.map(id => S.level(items[id]));
    const pct = Math.round(lv.filter(l => l >= 2).length / s.items.length * 100);
    const isOpen = open.indexOf(s.id) !== -1;
    return { pct, isOpen, done: pct >= 100, strong: lv.filter(l => l >= 3).length };
  }
  function mapHTML(items, open, cur) {
    return WP.Content.course.worlds.map(w => '<div class="season" style="--sc:' + (w.color || "#FFD27A") + '"><div class="season-h"><b>' + U.esc(w.title) + '</b><span>' + U.esc(w.subtitle || "") + '</span></div>' + worldHTML(w, items, open, cur) + '</div>').join("");
  }
  function worldHTML(w, items, open, cur) {
    const stages = WP.Content.stages, chapters = w.chapters;
    const pos = ["p-r", "p-c", "p-l"];
    return chapters.map(ch => {
      const sts = stages.filter(s => s.chapter === ch.id);
      const chOpen = sts.some(s => open.indexOf(s.id) !== -1);
      const total = sts.reduce((n, s) => n + s.items.length, 0);
      const got = sts.reduce((n, s) => n + s.items.filter(id => S.level(items[id]) >= 2).length, 0);
      const nodes = sts.map((s, i) => {
        const ss = stageState(s, items, open), isCur = cur && s.id === cur.id;
        const cls = ss.done ? "done" : isCur ? "cur" : ss.isOpen ? "open" : "locked";
        return '<button class="mnode ' + cls + ' ' + pos[i % 3] + '" data-act="peek" data-stage="' + s.id + '" style="--p:' + ss.pct + '" aria-label="' + U.esc(s.title) + '">' +
          (isCur ? '<span class="pin">' + U.avatar() + '</span>' : '') +
          '<span class="tok"><span class="tok-in">' + (ss.done ? U.ICON.star : ss.isOpen ? (i + 1) : U.ICON.lock) + '</span></span>' +
          '<span class="mlabel">' + U.esc(s.title) + (ss.isOpen && !ss.done ? '<small>' + ss.pct + '%</small>' : '') + '</span></button>';
      }).join("");
      return '<section class="district' + (chOpen ? "" : " dim") + '" style="--c:' + ch.color + '">' +
        '<div class="banner"><span class="medal-c">' + U.ICON[ch.icon || "star"] + '</span><div><b>' + U.esc(ch.title) + '</b><span>' + U.esc(ch.subtitle) + '</span></div><span class="cnt">' + got + '/' + total + '</span></div>' +
        '<div class="path"><svg class="trail" viewBox="0 0 300 330" preserveAspectRatio="none" aria-hidden="true"><path d="M240 40 C 240 110, 150 80, 150 165 S 60 220, 60 290" /></svg>' + nodes + '</div>' +
        (chOpen ? '' : '<p class="lock-note">' + U.ICON.lock + ' נפתח כשתתקדמי בשלב הראשון של הפרק הקודם</p>') +
        U.skyline(ch.icon) + '</section>';
    }).join("");
  }
  /* the line under the lights: what is lit, and what is waiting to be checked (never "0" right after learning) */
  function capLine(cur, items, rcN, rgN, lit, gate) {
    const waiting = cur.items.filter(id => items[id] && items[id].s !== "new" && !ML(items[id]).rec).length;
    const parts = [];
    if (rcN) parts.push('<b class="k-on">' + rcN + '</b> נשלפות');
    if (rgN - rcN > 0) parts.push('<b class="k-dim">' + (rgN - rcN) + '</b> מזוהות');
    if (waiting) parts.push(waiting + ' נלמדו ויידלקו כשתזהי אותן בחזרה');
    const head = parts.length ? parts.join(" · ") + ". " : "";
    return head + (lit >= gate ? 'השלב הבא כבר פתוח.' : 'עוד ' + (gate - lit) + ' אורות והשלב הבא נפתח.');
  }
  /* ---------- M6: the journal-of-a-journey look. Art comes from the approved illustrations (img/);
     every number, label and button on top of it is live. Positions over the art are in % of the art box. ---------- */
  const IC6 = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20v-6M10 20V9M15 20v-8M20 20V5"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l6 6-6 6"/></svg>',
    world: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z"/><path d="M12 6v14"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-4v-6h-4v6H6v-9H3z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
    bars: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="13" width="3.5" height="7" rx="1"/><rect x="10.2" y="9" width="3.5" height="11" rx="1"/><rect x="16.4" y="5" width="3.5" height="15" rx="1"/></svg>',
    leaf: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M20 22C19 13 23 5 33 2c1 10-5 17-13 20z"/><path d="M19 22C18 15 13 9 5 8c0 8 6 13 14 14z" opacity=".75"/></svg>',
    mountain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2 19l7-11 4 6 3-4 6 9z"/></svg>'
  };
  const AIC = {
    again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
    slow: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 17.5h13.5a2.5 2.5 0 0 0 0-5h-.6A6 6 0 0 0 5.5 12.6L4.3 15.6a1.4 1.4 0 0 0 .2 1.9z"/><circle cx="19" cy="9.6" r="1.9"/></svg>'
  };
  const SIGN61 = { daily: [170, 98, 385, 196], business: [130, 383, 355, 488], phrases: [505, 375, 705, 465], shows: [928, 662, 1132, 754] };
  const CHSIGN61 = { c5: [548, 136, 736, 240], c14: [896, 200, 1124, 296], c9: [862, 446, 1068, 556] };
  const TRACK6 = { business: ["עבודה וקריירה", "briefcase"], daily: ["שיחות יומיומיות", "chat"], phrases: ["ביטויים טבעיים", "quote"], shows: ["סדרות ומתח", "clapper"] };
  const artOf = ch => "img/ch61-" + (WP.Adapt ? WP.Adapt.track(ch) : "daily") + ".jpg";
  const pos6 = (x0, y0, x1, y1, W, H) => 'left:' + (x0 / W * 100).toFixed(2) + '%;top:' + (y0 / H * 100).toFixed(2) + '%;width:' + ((x1 - x0) / W * 100).toFixed(2) + '%;height:' + ((y1 - y0) / H * 100).toFixed(2) + '%';
  function nav6(active) {
    const T = [["map", "עולם", IC6.world], ["journal", "יומן", IC6.book], ["home", "בית", IC6.home], ["progress", "התקדמות", IC6.chart], ["settings", "הגדרות", IC6.gear]];
    const nf = Object.values(St.data.profile.found || {}).some(t => t > (St.data.profile.seenFound || 0));
    return '<nav class="nav6 links5" aria-label="ניווט">' + T.map(([a, t, i]) => '<button data-act="' + a + '" class="' + (a === active ? "on" : "") + '"><span class="ni">' + i + (a === "journal" && nf ? '<i class="dot5"></i>' : '') + '</span><span>' + t + '</span></button>').join("") + '</nav>';
  }
  function knowledge() {
    const items = St.data.items, all = WP.Content.items.length;
    const met = Object.values(items).filter(x => x && x.s !== "new").length;
    const m = WP.Mem ? WP.Mem.counts(items) : { rec: 0, rcl: 0 };
    const stable = Object.values(items).filter(x => x && x.s !== "new" && x.ivl >= 21).length;
    return { all, met, rec: m.rec, rcl: m.rcl, stable };
  }
  function showHome() {
    leave(); screen = "home"; WP.Session.stop(); document.body.classList.remove("in-session"); lantern();
    const now = St.now(), items = St.data.items, mode = St.data.profile.mode || "short", plan = S.plan(items, now, { mode });
    const open = S.unlocked(items), cur = currentStage(items, open, plan.rec && plan.rec.chapter);
    const dw = dayWords(plan) || { cta: "להמשיך את המסע", sub: "" };
    const qs = todayQuests(), weak = S.weak(items, 10), qn = qs.list.filter(x => x.done).length;
    const K = knowledge(), found = WP.Discover ? WP.Discover.list().filter(d => (St.data.profile.found || {})[d.id]).length : 0;
    const newFound = Object.values(St.data.profile.found || {}).filter(t => t > (St.data.profile.seenFound || 0)).length;
    const recCh = (plan.rec && WP.Content.chapters().find(c => c.id === plan.rec.chapter)) || (cur && WP.Content.chapters().find(c => c.id === cur.chapter));
    const d = plan.day || {}, dayLbl = { recover: "חיזוק וחזרה חכמה", light: "סבב קליל", challenge: "יום של אתגר", steady: plan.fresh.length ? "חזרות ומילים חדשות" : "חזרה חכמה" }[d.kind] || "חזרה חכמה";
    const W = 941, H = 560;
    root().innerHTML =
      '<div class="h5 m6">' +
      '<div class="hero61"><img class="logo61" src="img/h61-home.jpg" alt="WORDPLAY">' +
        '<header class="top6"><button class="ic6" data-act="progress" aria-label="התקדמות">' + IC6.chart + '</button><button class="ic6" id="sync" data-act="settings" aria-label="הגדרות, שמירה וגיבוי">' + IC6.menu + '</button></header>' +
      '</div>' +
      '<div class="note61"><img class="bust61" src="img/margo3d-bust.jpg" alt="מרגו"><div><b class="sig6">Margo</b><p>' + U.esc(greeting(plan)) + '</p></div></div>' +
      '<section class="today6"><span class="tag6" aria-hidden="true"></span>' +
        '<h2><i>' + IC6.leaf + '</i>הסבב של היום<i class="fl">' + IC6.leaf + '</i></h2>' +
        '<p class="rec6">המלצה אישית עבורך' + (recCh ? ' <span>•</span> פרק: ' + U.esc(recCh.title) : '') + '</p>' +
        '<div class="meta6"><span>' + IC6.bars + ' ≈ ' + plan.minutes + ' דקות</span><i></i><span>' + IC6.target + ' ' + dayLbl + '</span></div>' +
        '<div class="mode5" role="radiogroup" aria-label="אורך הסבב">' + MODES.map(([m, t]) => '<button role="radio" aria-checked="' + (m === mode) + '" class="' + (m === mode ? "on" : "") + '" data-act="mode" data-m="' + m + '">' + t + '</button>').join("") + '</div>' +
        '<button class="cta5 cta6" data-act="' + (dw.free ? "free" : "go") + '"><span>' + (dw.free ? dw.cta : "בואי נתחיל") + '<small>' + U.esc(dw.sub) + '</small></span><span class="go5">' + IC6.play + '</span></button>' +
      '</section>' +
      '<h3 class="sec6"><span>המסע שלי</span></h3>' +
      '<div class="tiles6">' +
        '<button class="tile6" data-act="bank"><img src="img/o61-books.jpg" alt=""><b>בנק המילים</b><span>' + K.met + ' מתוך ' + K.all + ' מילים וביטויים</span></button>' +
        '<button class="tile6" data-act="map"><img src="img/o61-globe.jpg" alt=""><b>הפרקים</b><span>' + WP.Content.chapters().length + ' עולמות תוכן</span></button>' +
        '<button class="tile6" data-act="journal"><img src="img/o61-pencils.jpg" alt="">' + (newFound ? '<em class="badge6">' + newFound + '</em>' : '') + '<b>יומן המסע</b><span>' + found + ' גילויים ואוספים</span></button>' +
      '</div>' +
      '<button class="prog6" data-act="progress"><img src="img/o61-balloon.jpg" alt=""><div><h3>' + IC6.mountain + ' ההתקדמות שלי</h3><p>' + K.rec + ' מזוהות · ' + K.rcl + ' נשלפות · ' + K.stable + ' יציבות</p><div class="bar6"><i style="width:' + Math.max(2, Math.round(K.met / K.all * 100)) + '%"></i></div><small>' + K.met + ' מתוך ' + K.all + ' כבר בדרך · נמדד</small></div></button>' +
      '<div class="more6"><button data-act="quests">משימות היום ' + qn + '/3</button>' + (weak.length >= 3 ? '<button data-act="weak">חיזוק ' + weak.length + ' מילים</button>' : '') + '<button data-act="wardrobe">מרגו</button></div>' +
      nav6("home") + '</div>';
    syncBadge();
  }

  /* the world map: the valley art with live pins, one per track, and the chapter carousel */
  let mapIdx = null;
  function showMap(track) {
    leave(); screen = "map"; document.body.classList.remove("in-session");
    const items = St.data.items, open = S.unlocked(items), K = knowledge(), W = 941, H = 1120;
    const chs = WP.Content.chapters().filter(c => !track || (WP.Adapt && WP.Adapt.track(c.id) === track));
    const plan = S.plan(items, St.now(), { mode: St.data.profile.mode || "short" }), recId = (plan.rec && plan.rec.chapter) || null;
    if (mapIdx === null || mapIdx >= chs.length) mapIdx = Math.max(0, chs.findIndex(c => c.id === (St.data.profile.focus || recId)));
    const tStat = t => { const ids = WP.Content.chapters().filter(c => WP.Adapt && WP.Adapt.track(c.id) === t).flatMap(c => WP.Content.stages.filter(s => s.chapter === c.id).flatMap(s => s.items)); return ids.filter(id => items[id] && items[id].s !== "new").length + "/" + ids.length; };
    const PINS = { shows: { i: [730, 306, 810, 372], l: [682, 358, 858, 418] }, daily: { i: [377, 470, 455, 534], l: [328, 518, 506, 578] }, business: { i: [662, 518, 740, 584], l: [608, 569, 802, 630] }, phrases: { i: [512, 672, 591, 742], l: [460, 726, 656, 786] } };
    const MW = 1199, MH = 1010;
    const doneCh = WP.Content.chapters().filter(c => WP.Content.stages.filter(x => x.chapter === c.id).every(x => S.meets(x, items))).length;
    const ch = chs[mapIdx] || chs[0], sts = WP.Content.stages.filter(s => s.chapter === ch.id), chNo = WP.Content.chapters().findIndex(c => c.id === ch.id) + 1;
    const chOpen = sts.some(s => open.indexOf(s.id) !== -1);
    const dots = sts.map(s => { const done = S.meets(s, items), on = open.indexOf(s.id) !== -1; return '<i class="' + (done ? "done" : on ? "on" : "") + '">' + (done ? U.ICON.check : "") + '</i>'; }).join("");
    const lit = sts.reduce((n, s) => n + s.items.filter(id => items[id] && items[id].s !== "new").length, 0);
    root().innerHTML = '<div class="h5 m6 map6s">' +
      '<header class="top6 map61top"><button class="ic6" data-act="home" aria-label="לבית">' + IC6.back + '</button><button class="ic6" data-act="settings" aria-label="הגדרות">' + IC6.menu + '</button></header>' +
      '<div class="art6 map61" style="background-image:url(img/map61.jpg);aspect-ratio:1199/1010">' +
        '<div class="mt61" style="' + pos6(380, 0, 820, 108, MW, MH) + '"><b>מפת העולמות</b><small>שלום דנה</small></div>' +
        Object.keys(SIGN61).map(t => '<button class="sg61' + (track === t ? " on" : "") + '" data-act="maptrack" data-t="' + t + '" aria-pressed="' + (track === t) + '" style="' + pos6(...SIGN61[t], MW, MH) + '"><b>' + U.ICON[TRACK6[t][1]] + TRACK6[t][0] + '</b><small>' + tStat(t) + '</small></button>').join("") +
        Object.keys(CHSIGN61).map(id => { const c = WP.Content.chapters().find(x => x.id === id); return c ? '<button class="sg61 ch' + (ch.id === id ? " on" : "") + '" data-act="mapch" data-ch="' + id + '" style="' + pos6(...CHSIGN61[id], MW, MH) + '"><b>' + U.esc(c.title) + '</b><small>פרק ' + (WP.Content.chapters().indexOf(c) + 1) + '</small></button>' : ''; }).join("") +
        '<div class="sg61 cnt" style="' + pos6(380, 676, 620, 800, MW, MH) + '"><b>' + WP.Content.chapters().length + ' פרקים</b><small>4 מסלולים</small></div>' +
        '<div class="brd61" style="' + pos6(26, 712, 280, 958, MW, MH) + '"><b>ההתקדמות שלי</b><div class="bar6"><i style="width:' + Math.max(2, Math.round(K.met / K.all * 100)) + '%"></i></div><span>' + IC6.book + K.met + '/' + K.all + ' פגשת</span><span>' + U.ICON.check + doneCh + '/' + WP.Content.chapters().length + ' פרקים הושלמו</span></div>' +
      '</div>' +
      '<section class="chcard6">' +
        '<button class="arr6 prev" data-act="mapnav" data-d="-1" aria-label="הפרק הקודם">' + IC6.back + '</button>' +
        '<div class="cc6"><img src="' + artOf(ch.id) + '" alt=""><div class="ct6"><span class="no6">פרק ' + chNo + '</span><h2>' + U.esc(ch.title) + '</h2><p class="en">' + U.esc(ch.en || "") + '</p>' +
          '<div class="dots6">' + dots + '</div><small>' + lit + ' מתוך ' + sts.reduce((n, s) => n + s.items.length, 0) + ' פגשת · ' + (chOpen ? (St.data.profile.focus === ch.id ? "נבחר על ידך" : ch.id === recId ? "מומלץ עכשיו" : "פתוח") : "נפתח בהמשך הדרך") + '</small>' +
          (chOpen ? '<button class="cta6s" data-act="mapgo" data-ch="' + ch.id + '">המשך ללמוד ' + IC6.back.replace('M10 6l6 6-6 6', 'M14 6l-6 6 6 6') + '</button>' : '<button class="cta6s off" data-act="peek" data-stage="' + sts[0].id + '">להציץ בפרק</button>') +
        '</div></div>' +
        '<button class="arr6 next" data-act="mapnav" data-d="1" aria-label="הפרק הבא">' + IC6.back + '</button>' +
      '</section>' +
      (track ? '<button class="clr6" data-act="maptrack" data-t="">כל הפרקים</button>' : '') +
      nav6("map") + '</div>';
    showMap.track = track;
  }
  function flatWorld(host, isl, say) {
    host.classList.add("flat");
    host.innerHTML = '<div class="flat-in">' + say + isl.map(d => '<button class="flat-i' + (d.open ? "" : " ghost") + (d.cur ? " cur" : "") + '" data-act="chapter" data-ch="' + d.id + '"><b>' + d.title + '</b><span>' + (d.sub || "עוד לא נפתח") + '</span></button>').join("") + '</div>';
  }
  function showChapter(chId) {
    const ch = WP.Content.chapters().find(c => c.id === chId); if (!ch) return;
    const items = St.data.items, open = S.unlocked(items), sts = WP.Content.stages.filter(s => s.chapter === chId);
    closeSheet();
    const sheet = document.createElement("div"); sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="' + U.esc(ch.title) + '"><div class="sheet-h"><div><small style="color:var(--muted)">' + U.esc(ch.subtitle || "") + '</small><br><b>' + U.esc(ch.title) + '</b></div><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      sts.map((s, i) => { const ss = stageState(s, items, open), done = S.meets(s, items); return '<button class="st4' + (ss.isOpen ? "" : " locked") + (done ? " done" : "") + '" data-act="peek" data-stage="' + s.id + '"><span class="n">' + (done ? U.ICON.check : ss.isOpen ? (i + 1) : U.ICON.lock) + '</span><span class="t"><b>' + U.esc(s.title) + '</b><small>' + (ss.isOpen ? ss.pct + "% נשלפו" + (done ? " · הבניין עומד" : " · הבניין בבנייה") : "שרטוט. נפתח כשהשלב הקודם עובר 60%") + '</small></span><span class="bar"><i style="width:' + ss.pct + '%"></i></span></button>'; }).join("") +
      '<p class="honest-s">כל שלב הוא מבנה על האי. הגובה שלו הוא אחוז המילים שנשלפו בהצלחה, לפי מה שנמדד.</p></div>';
    document.body.appendChild(sheet);
  }
  function showQuests() {
    const qs = todayQuests(); closeSheet();
    const sheet = document.createElement("div"); sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="המשימות של היום"><div class="sheet-h"><b>המשימות של היום</b><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      qs.list.map(x => { const d = QMAP[x.id]; return '<div class="q4' + (x.done ? " done" : "") + '"><span class="qi">' + (x.done ? U.ICON.check : U.ICON.bolt) + '</span><div class="qt"><b>' + U.esc(d.t) + '</b><span class="qbar"><i style="width:' + Math.min(100, Math.round(x.prog / d.n * 100)) + '%"></i></span></div><span class="qr">+10 ' + U.ICON.star + '</span></div>'; }).join("") +
      '<p class="honest-s">שלוש משימות ביום, מתחלפות בחצות. כולן יחד: בונוס 15 כוכבים. הכוכבים פותחים בגדים למרגו ולא מודדים זיכרון.</p></div>';
    document.body.appendChild(sheet);
  }
  function showProgress() {
    const items = St.data.items, c = S.counts(items), ach = St.data.profile.ach || {}, now = St.now();
    const week = [...Array(7)].map((_, i) => St.data.profile.days[St.dayKey(now - (6 - i) * 86400000)] ? 1 : 0);
    closeSheet();
    const sheet = document.createElement("div"); sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="התקדמות"><div class="sheet-h"><b>התקדמות</b><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      (WP.Mem ? (() => { const m = WP.Mem.counts(items), rt = WP.Mem.retention(St.data.profile, 7), pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
        return '<div class="pg4">' + LV.map(([k, , t]) => '<div><b>' + m[k] + '</b><span>' + t + '</span></div>').join("") + '</div><p class="free5">שליפה חופשית, בלי שום רמז: עוד לא נמדדת. תתווסף בעתיד בבדיקת דיבור.</p>' +
          '<div class="ret5"><div><b>' + pct(rt.rOk, rt.rN) + '</b><span>זיהוי בחזרות, 7 ימים</span><small>' + rt.rN + ' ניסיונות · נמדד</small></div><div><b>' + pct(rt.cOk, rt.cN) + '</b><span>שליפה בחזרות, 7 ימים</span><small>' + rt.cN + ' ניסיונות · נמדד</small></div><div><b>' + pct(rt.claimsOk, rt.claims) + '</b><span>"יש לי" שהתאמת</span><small>' + rt.claims + ' פעמים · דיווח שנבדק</small></div></div>' +
          '<p class="honest-s">מזהה: בחרת נכון מתוך אפשרויות, אחרי השהיה. שליפה מדווחת: אמרת "יש לי" לפני שראית משהו, והבחירה או הבנייה אישרו, בשני ימים נפרדים. הרכבה: בנית את הביטוי מאריחי מילים בשני ימים נפרדים. זו לא שליפה חופשית, כי המילים גלויות. בהקשר: שליפה מדווחת בתוך שני משפטים שונים. "יש לי" שלא התאמת מוריד את הרמה עד ההצלחה הבאה.' + (rt.rN + rt.cN < 20 ? ' עדיין מעט נתונים, האחוזים יתייצבו עם הזמן.' : '') + '</p>'; })()
      : '<div class="pg4"><div><b>' + c.seen + '</b><span>נפגשו</span></div><div><b>' + c.understood + '</b><span>נשלפו</span></div><div><b>' + c.solid + '</b><span>יציבות 3+ ימים</span></div><div><b>' + c.strong + '</b><span>יציבות 21+ ימים</span></div></div>') +
      '<div class="wk4">' + week.map((d, i) => '<i class="' + (d ? "on" : "") + '"></i>').join("") + '<span>7 הימים האחרונים</span></div>' +
      '<div class="sec4">הישגים · ' + ACH.filter(a => ach[a.id]).length + '/' + ACH.length + '</div>' +
      '<div class="ach4">' + ACH.map(a => '<div class="' + (ach[a.id] ? "got" : "") + '"><span class="m">' + (ach[a.id] ? U.ICON.star : U.ICON.lock) + '</span><b>' + U.esc(a.t) + '</b><small>' + U.esc(a.d) + '</small></div>').join("") + '</div>' +
      '<p class="honest-s">כל המספרים כאן נמדדו באפליקציה. "נשלפה" = עניתי נכון בלי רמז, או דיווחתי בשליפה שקטה.</p></div>';
    document.body.appendChild(sheet);
  }

  function showPeek(stageId) {
    const s = WP.Content.stages.find(x => x.id === stageId); if (!s) return;
    const items = St.data.items, open = S.unlocked(items), ss = stageState(s, items, open);
    const dots = id => { const l = S.level(items[id]); return '<span class="lvl">' + [1, 2, 3, 4].map(k => '<i class="' + (l >= k ? "on" : "") + '"></i>').join("") + '</span>'; };
    const sheet = document.createElement("div");
    sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="' + U.esc(s.title) + '" style="--c:' + s.color + '">' +
      '<div class="sheet-h"><div><small style="color:var(--muted)">' + U.esc(s.chapterTitle) + '</small><br><b>' + U.esc(s.title) + '</b></div><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      (ss.isOpen ? '<p class="peek-sub">' + ss.pct + '% נשלפו · ' + ss.strong + ' יציבות</p>' : '<p class="peek-sub">השלב נפתח כש-60% מהשלב הקודם נשלפו. אפשר כבר להציץ.</p>') +
      '<div class="peek-list">' + s.items.map(id => { const it = WP.Content.byId[id], seen = S.level(items[id]) >= 1; return '<div class="pw' + (seen ? "" : " hid") + '"><span class="en">' + U.esc(it.en) + '</span><span class="he">' + (seen ? U.esc(it.he) : "עוד לא נפגשתן") + '</span>' + dots(id) + '</div>'; }).join("") + '</div>' +
      '<p class="honest-s">הסימנים לכל מילה: ז מזהה · ש שליפה מדווחת · ר הרכבה · ה בהקשר. לפי מה שנמדד באפליקציה.</p>' +
      (ss.isOpen && St.data.profile.focus !== s.chapter ? '<button class="cta5 small" data-act="focus" data-ch="' + s.chapter + '"><span>מילים חדשות מהפרק הזה<small>במקום ההמלצה האוטומטית · החזרות ממשיכות מכל הפרקים</small></span><span class="go5">' + ARROW + '</span></button>'
        : St.data.profile.focus === s.chapter ? '<button class="ghost5 wide" data-act="focusoff">לחזור להמלצה האוטומטית</button>' : ''
      ) +
      '</div>';
    document.body.appendChild(sheet);
  }

  /* ---------- session ---------- */
  function stepPill(e) { const el = document.querySelector('#step6 b'); if (el && e.detail) el.textContent = e.detail.pos + ' / ' + e.detail.total; }
  function startSession(extra, weak, mode) {
    mode = mode || St.data.profile.mode || "short";
    const plan = S.plan(St.data.items, St.now(), { extraNew: extra, weak: weak, mode: mode });
    plan.mode = weak ? "short" : mode;
    if (!plan.reviews.length && !plan.fresh.length) { showHome(); return; }
    leave();
    lantern();
    before = { st: {}, mc: WP.Mem ? WP.Mem.counts(St.data.items) : null, ml: Object.fromEntries(Object.keys(St.data.items).map(id => [id, ML(St.data.items[id])])), lv: Object.fromEntries(Object.keys(St.data.items).map(id => [id, S.level(St.data.items[id])])), counts: S.counts(St.data.items), open: S.unlocked(St.data.items).length, fr: Object.fromEntries(WP.Content.stages.map(s => [s.id, fracOf(s, St.data.items)])), done: Object.fromEntries(WP.Content.stages.map(s => [s.id, S.meets(s, St.data.items)])) };
    screen = "session";
    const open0 = S.unlocked(St.data.items), bandStage = currentStage(St.data.items, open0) || WP.Content.stages[0];
    const bch = WP.Content.chapters().find(c => c.id === bandStage.chapter) || {};
    document.body.classList.add("in-session");
    const W = 941, H = 470, chNo = WP.Content.chapters().findIndex(c => c.id === bandStage.chapter) + 1;
    root().innerHTML =
      '<header class="hp6 hp61"><div class="bar61">' +
        '<button class="x5 ic6" data-act="home" aria-label="לעצור ולשמור">' + IC6.back + '</button>' +
        '<span class="chp6">פרק ' + chNo + ' · ' + U.esc(bch.title || bandStage.chapterTitle) + '</span>' +
        '<span class="step6" id="step6">' + IC6.mountain + '<b>1 / ' + (plan.reviews.length + plan.fresh.length) + '</b></span>' +
      '</div><div class="mgrow61"><img class="mg61" src="img/margo3d.jpg" alt="">' +
        '<div id="quip" class="quip q6 on" role="status" aria-live="polite">' + (plan.fresh.length ? "מילים חדשות מחכות היום..." : "יוצאות לחזור על מה שכבר שלך.") + '</div>' +
        '<div class="aud61"><button data-act="areplay" aria-label="להשמיע שוב">' + AIC.again + '<span>שוב</span></button><button data-act="aslow" aria-label="להשמיע לאט">' + AIC.slow + '<span>לאט</span></button></div>' +
      '</div><div id="strack" class="track6"><div id="sfill" class="fill"></div></div>' +
      '<span id="combo" class="combo" hidden></span><span class="pill5" id="sstars" hidden data-base="' + (St.data.profile.stars || 0) + '">' + U.ICON.star + '<b>' + (St.data.profile.stars || 0) + '</b></span></header>' +
      '<main class="stage-wrap"><section id="stage" class="stage" aria-live="polite"></section></main><footer id="actions" class="actions"></footer>';
    document.addEventListener("wp:step", stepPill);
    try { U.audioWarm([].concat(plan.reviews, plan.fresh).map(x => { const it = WP.Content.byId[x && x.id || x]; return it ? U.akey("n", it.en) : ""; })); } catch (e) {}
    WP.Session.start(plan, finish);
  }

  function finish(sum) {
    const now = St.now(), items = St.data.items;
    let firstMiss = 0, comeback = false;
    for (const id in sum.res) {
      const r = sum.res[id], prev = items[id];
      let result;
      if (r.kind === "new") { result = r.learned ? "learned" : "notyet"; if (r.firstOk === false) firstMiss++; }
      else { if (r.firstOk === null) continue; result = r.failed ? "fail" : r.partial ? "partial" : (WP.Mem && !r.recalled && !r.assembled && !ML(prev).rcl && !ML(prev).asm) ? "recog" : "good"; if (r.firstOk === false) firstMiss++; if ((result === "good" || result === "recog") && prev && prev.ivl >= 1) comeback = true; }
      if (r.early && !r.failed) continue;   // free practice: a correct early answer does not move the schedule
      if (prev) before.st[id] = JSON.parse(JSON.stringify(prev));
      St.putItem(id, S.grade(Object.assign(S.fresh(), prev || {}), result, now, { kind: r.missKind }));
    }
    const after = S.counts(items), openNow = S.unlocked(items);
    const unlockedStage = openNow.length > before.open;
    const chapterDone = WP.Content.chapters().some(ch => { const ids = WP.Content.stages.filter(s => s.chapter === ch.id).flatMap(s => s.items); return ids.length && ids.every(id => S.level(items[id]) >= 2); });
    const types = new Set(); Object.values(items).forEach(st => Object.keys(st.tr || {}).forEach(t => types.add(t)));
    const got = [], qs = todayQuests(), qDone = [];
    qs.list.forEach(x => { if (x.done) return; const d = QMAP[x.id]; x.prog = Math.min(d.n, Math.max(x.prog, d.f(sum))); if (x.prog >= d.n) { x.done = true; qDone.push(d); } });
    let starsGain = sum.stats.stars + 5 + qDone.length * 10;
    const bonus = !qs.bonus && qs.list.every(x => x.done); if (bonus) { qs.bonus = true; starsGain += 15; }
    sum.starsGain = starsGain; sum.qDone = qDone; sum.bonus = bonus;
    St.touchProfile(p => {
      p.quests = qs; p.stars = (p.stars || 0) + starsGain;
      p.sessions = (p.sessions || 0) + 1;
      if (WP.Discover) sum.found = WP.Discover.sync(p, items);
      if (WP.Adapt) { const rvs = Object.values(sum.res).filter(r => r.kind === "review" && r.firstOk !== null); WP.Adapt.log(p, { t: now, ms: Math.min(sum.ms, 3600000), n: sum.steps, rv: rvs.length, ok: rvs.filter(r => r.firstOk === true).length, nw: Object.values(sum.res).filter(r => r.kind === "new").length, mode: sum.mode || "short" }); }
      const k = St.dayKey(now); p.days[k] = (p.days[k] || 0) + Object.keys(sum.res).length;
      const award = id => { if (!p.ach[id]) { p.ach[id] = now; got.push(id); } };
      award("first");
      if (after.understood >= 10) award("ten");
      if (after.understood >= 30) award("thirty");
      if (after.understood >= 50) award("fifty");
      if (after.understood >= 100) award("hundred");
      if (unlockedStage) award("stage");
      if (chapterDone) award("chapter");
      if (comeback) award("comeback");
      if (after.solid >= 1) award("veteran");
      if (Object.keys(sum.res).length >= 8 && firstMiss === 0) award("perfect");
      if (sum.best >= 10) award("combo10");
      if (Object.keys(p.days).length >= 3) award("days3");
      if (Object.keys(p.days).length >= 7) award("days7");
      if (["listen", "gap", "recall", "pick", "reverse", "match", "scene"].every(t => types.has(t))) award("allgames");
    });
    St.flushNow();
    showEnd(sum, after, got, unlockedStage, openNow);
  }

  function showEnd(sum, after, got, unlockedStage, openNow) {
    leave(); screen = "end"; document.body.classList.remove("in-session"); lantern();
    const items = St.data.items, res = sum.res, ids = Object.keys(res);
    const nw = ids.filter(id => res[id].kind === "new"), rv = ids.filter(id => res[id].kind === "review");
    const learned = nw.filter(id => res[id].learned), shaky = nw.filter(id => !res[id].learned);
    const kept = rv.filter(id => res[id].firstOk === true), slipped = rv.filter(id => res[id].firstOk !== true);
    const nextPlan = S.plan(items, St.now(), { mode: St.data.profile.mode || "short" });
    const gains = WP.Adapt ? WP.Adapt.gains(before.st || {}, items) : { stronger: [], back: [] }, ctxNew = sum.stats.ctxNew || 0;
    const newStage = unlockedStage ? WP.Content.stages.find(s => s.id === openNow[openNow.length - 1]) : null;
    let best = null;
    WP.Content.stages.forEach(s => { const f = fracOf(s, items), d = f - (before.fr[s.id] || 0); if (d > 0 && (!best || d > best.d)) best = { s, d }; });
    const stg = best ? best.s : (WP.Content.stages.find(x => x.id === ids.map(id => WP.Content.stageOf[id]).filter(Boolean)[0]) || WP.Content.stages[0]);
    const litNow = recOf(stg, items), litBefore = stg.items.filter(id => before.ml[id] && before.ml[id].rec).length;
    const mc = WP.Mem ? WP.Mem.counts(items) : null, mb = before.mc || mc;
    const claims = ids.filter(id => res[id].recalled || res[id].claimMiss), recalledN = ids.filter(id => res[id].recalled).length;
    const nowDone = S.meets(stg, items), wasDone = before.done[stg.id];
    const builds = ids.filter(id => res[id].assembled).length;
    const ch = WP.Content.chapters().find(c => c.id === stg.chapter);
    const chd = chapterData(items, S.unlocked(items), stg).find(x => x.id === stg.chapter);
    const gain = litNow - litBefore, tier = newStage ? 4 : !wasDone && nowDone ? 3 : gain >= 4 ? 2 : gain > 0 ? 1 : 0;
    const head = tier === 0 && gains.stronger.length ? "הזיכרון התחזק" : tier === 0 && gains.back.length ? "מילים חזרו" : ["סבב הושלם", "האורות מתרבים", "העמק מאיר", "שלב הושלם", "נפתחה דרך חדשה"][tier];
    // the day's measured gains, most meaningful first, at most four
    const facts = [
      [gains.stronger.length, gains.stronger.length === 1 ? "התחזקה לשבוע+" : "התחזקו לשבוע+"],
      [gains.back.length, gains.back.length === 1 ? "חזרה אחרי החלקה" : "חזרו אחרי החלקה"],
      [learned.length, learned.length === 1 ? "מילה חדשה" : "מילים חדשות"],
      [ctxNew, ctxNew === 1 ? "משפט חדש" : "משפטים חדשים"],
      [builds, builds === 1 ? "ביטוי נבנה" : "ביטויים נבנו"],
      [kept.length, "חזרות נשמרו"]
    ].filter(f => f[0] > 0).slice(0, 4);
    const nx = nextPlan.reviews.length ? { act: "more", t: "עוד סבב", s: "חזרות שמחכות · כ-" + nextPlan.minutes + " דק'" }
      : nextPlan.fresh.length ? { act: "more", t: "עוד סבב", s: nextPlan.fresh.length + " מילים חדשות" }
      : { act: "free", t: "משחק חופשי", s: "כל סבב מעכשיו הוא בונוס" };
    const lvN = L => (L.rec ? 1 : 0) + (L.rcl ? 1 : 0) + (L.asm ? 1 : 0) + (L.ctx ? 1 : 0);

    const up = Object.keys(sum.res).filter(id => lvN(ML(items[id])) > lvN(before.ml[id] || {})).sort((x, y) => lvN(ML(items[y])) - lvN(ML(items[x])));
    const dots = id => tri(items[id]);
    const openAfter = S.unlocked(items), nxt = currentStage(items, openAfter);
    const gateN = nxt ? Math.max(0, Math.ceil(nxt.items.length * .6) - litOf(nxt, items)) : 0;
    const teaser = nxt ? (nxt.id === stg.id ? (gateN > 0 ? "עוד " + gateN + " אורות כאן, והשלב הבא נפתח." : "השלב הבא כבר פתוח ומחכה.") : 'הבא בדרך: "' + U.esc(nxt.title) + '"' + (nxt.chapter !== stg.chapter ? " בעמק חדש." : ".")) : "";
    const reveal = newStage && newStage.chapter === stg.chapter ? newStage.inChapter : null;
    const line = litNow > litBefore ? (litNow - litBefore === 1 ? "אור חדש נדלק" : (litNow - litBefore) + " אורות חדשים נדלקו") + ' ב"' + U.esc(stg.title) + '". כל אור הוא מילה שזכרת.' : 'האורות של "' + U.esc(stg.title) + '" ממשיכים לדלוק. כל חזרה שומרת עליהם.';
    const wl = (arr, cls) => arr.map(id => { const it = WP.Content.byId[id]; return '<span class="' + cls + '">' + U.esc(it.en) + '</span>'; }).join("");
    U.tone(unlockedStage ? "unlock" : "end");
    root().innerHTML =
      '<div class="e5 m6 tier' + tier + '"><div class="end61"><img class="logo61" src="img/h61-home.jpg" alt=""><div class="note61"><img class="mg61 big" src="img/margo3d-happy.jpg" alt=""><div><b class="sig6">Margo</b><p id="quip" class="quipn">' + U.esc(head) + '</p></div></div></div>' +
      '<header class="top5 onsky"><span class="kick5 light">' + U.esc(stg.chapterTitle) + ' · ' + U.esc(stg.title) + '</span><span class="sp"></span><span class="pill5" id="estars">' + U.ICON.star + '<b>' + ((St.data.profile.stars || 0) - sum.starsGain) + '</b></span></header>' +
      '<section class="sheet5 end5">' +
      '<span class="kick5">' + head + '</span><h2 class="h5t">' + U.esc(stg.title) + '</h2><p class="lead5">' + line + '</p>' +
      (facts.length ? '<div class="gain5">' + facts.map((f, k) => '<div style="animation-delay:' + (1.3 + k * .14).toFixed(2) + 's"><b>' + f[0] + '</b><span>' + f[1] + '</span></div>').join("") + '</div>' : '') +
      (up.length ? '<div class="up5">' + up.slice(0, 5).map((id, k) => '<span style="animation-delay:' + (1.9 + k * .12).toFixed(2) + 's"><bdi class="en">' + U.esc(WP.Content.byId[id].en) + '</bdi>' + dots(id) + '</span>').join("") + '</div>' : '') +
      '<div class="rw5"><span class="pill5 lt">' + U.ICON.star + '<b id="gcount">+0</b></span>' + (got.length ? '<span class="ach5">' + got.map(id => ACHMAP[id].t).join(" · ") + '</span>' : sum.qDone.length ? '<span class="ach5">' + sum.qDone.map(q => U.esc(q.t)).join(" · ") + (sum.bonus ? " · בונוס" : "") + '</span>' : '') + '</div>' +
      (newStage ? '<div class="unl5">נפתח: <b>' + U.esc(newStage.chapterTitle) + ' · ' + U.esc(newStage.title) + '</b></div>' : '') +
      ((sum.found || []).length ? '<div class="find5">' + sum.found.slice(0, 2).map(d => '<div class="fd"><span class="fi">' + (d.kind === "meet" ? U.person(d.who, "h") : d.kind === "find" ? WP.Discover.objSVG(d.obj) : '<canvas class="sc-paint" data-icon="' + d.icon + '"></canvas>') + '</span><div><small>' + (d.kind === "meet" ? "מפגש חדש" : d.kind === "find" ? "חפץ נסתר נמצא" : "גלויה חדשה ביומן") + '</small><b>' + U.esc(d.title) + '</b><span>' + U.esc(d.sub) + '</span></div></div>').join("") + '</div>' : '') +
      '<details class="det5"><summary>פירוט הסבב</summary>' +
        (mc ? '<div class="know5">' + LV.map(([k, , t]) => '<div><b>' + mc[k] + '</b><span>' + t + '</span><em>' + (mc[k] - (mb[k] || 0) > 0 ? '+' + (mc[k] - (mb[k] || 0)) : '·') + '</em></div>').join("") + '</div>' : '') +
        '<span class="sm5">' + learned.length + '/' + nw.length + ' חדשות נקלטו · ' + kept.length + '/' + rv.length + ' חזרות נשמרו בניסיון ראשון' + (claims.length ? ' · ' + recalledN + '/' + claims.length + ' שליפות מדווחות אומתו' : '') + (builds ? ' · ' + builds + ' ביטויים נבנו' : '') + (ctxNew ? ' · ' + ctxNew + ' משפטים שלא ראית קודם' : '') + '. הכול נמדד באפליקציה. "התחזקו" = המרווח עבר שבוע או שלושה שבועות.</span>' +
        ((shaky.length + slipped.length) ? '<span class="sm5">יחזרו בקרוב:</span><div class="wl5">' + wl(shaky, "sh") + wl(slipped, "sh") + '</div>' : '') +
        (teaser ? '<span class="sm5">' + teaser + '</span>' : '') +
      '</details>' +
      '<div class="btns5"><button class="ghost5" data-act="home">למסע</button><button class="cta5 small" data-act="' + nx.act + '"><span>' + nx.t + '<small>' + nx.s + '</small></span><span class="go5">' + ARROW + '</span></button></div>' +
      '</section></div>';
    requestAnimationFrame(() => paintCanvases(root()));
    if (false && WP.Horizons && ch) { try { world = WP.Horizons.finale(document.getElementById("world"), { icon: ch.icon, stages: chd.stages, focus: stg.inChapter, from: litBefore, to: litNow, done: !wasDone && nowDone, tier, reveal }); } catch (e) { console.error(e); } }
    const gc = document.getElementById("gcount"), es = document.querySelector("#estars b"), base = (St.data.profile.stars || 0) - sum.starsGain;
    let n = 0; const step = Math.max(1, Math.round(sum.starsGain / 20));
    setTimeout(() => { const tick = setInterval(() => { n = Math.min(sum.starsGain, n + step); if (gc) gc.textContent = "+" + n; if (es) es.textContent = base + n; if (n >= sum.starsGain) clearInterval(tick); }, 40); }, 1200);
    setTimeout(() => U.quip(got.length ? "הישג חדש. אני מפנה לו מקום על המדף." : !wasDone && nowDone ? "כל המגדל מואר. זה שלך עכשיו." : litNow > litBefore ? "רואה את האורות? כל אחד מהם זו מילה שנשארה." : "גם שמירה על אור היא התקדמות.", "h", true), 2400);
  }

  /* ---------- M5.5 journal: postcards, people and objects, each earned by measured knowledge ---------- */
  function showJournal() {
    closeSheet();
    const items = St.data.items, all = WP.Discover.list(), found = St.data.profile.found || {}, st = WP.Discover.state(items);
    const has = d => !!(found[d.id] || st[d.id]), n = all.filter(has).length;
    const sec = (kind, title, note) => { const L = all.filter(d => d.kind === kind); return '<section class="jr-sec"><h3>' + title + ' <small>' + L.filter(has).length + '/' + L.length + '</small></h3><p class="jr-note">' + note + '</p><div class="jr-grid ' + kind + '">' + L.map(d => {
      const ok = has(d), ch = WP.Content.chapters().find(c => c.id === d.ch) || {};
      const art = kind === "glow" ? '<canvas class="sc-paint" data-icon="' + ch.icon + '"></canvas>' : kind === "meet" ? U.person(d.who, ok ? "h" : "n") : WP.Discover.objSVG(d.obj);
      return '<div class="jr ' + (ok ? "got" : "lock") + '"><span class="art">' + art + (ok ? '' : '<i class="lk">' + U.ICON.lock + '</i>') + '</span><b>' + (ok ? U.esc(d.title) : U.esc(kind === "meet" ? "מישהו מחכה" : kind === "find" ? "משהו נסתר" : "גלויה מ" + ch.title)) + '</b><small>' + U.esc(ok ? d.sub : d.cond) + '</small></div>'; }).join("") + '</div></section>'; };
    const sheet = document.createElement("div"); sheet.className = "sheet-wrap full"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet jr5" role="dialog" aria-label="יומן המסע"><div class="sheet-h"><div><small class="eyebrow5">יומן המסע</small><br><b>' + n + ' מתוך ' + all.length + ' גילויים</b></div><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      '<p class="jr-lead">כל גילוי נפתח רק כשהידע באמת גדל: מפגש כשהשלב הראשון בפרק עובר את הרף, חפץ נסתר כש-8 מילים נשלפות, וגלויה כש-16 מילים יציבות שלושה שבועות. בלי נקודות ובלי קיצורי דרך.</p>' +
      sec("glow", "גלויות", "עמק שהזיכרון שלו יציב מקבל אורות ערב, והגלויה שלו נכנסת לכאן.") + sec("meet", "מפגשים", "אנשים שגרים בעמקים. הם מופיעים בשיחות ובעולם.") + sec("find", "חפצים", "דברים קטנים שמתגלים בעמק כשהמילים שלו נשלפות.") + '</div>';
    document.body.appendChild(sheet);
    requestAnimationFrame(() => paintCanvases(sheet));
    St.touchProfile(p => p.seenFound = St.now());
  }
  function paintCanvases(root) {
    root.querySelectorAll("canvas.sc-paint[data-icon]").forEach(cv => { const ch = WP.Content.chapters().find(c => c.icon === cv.dataset.icon); if (ch) cv.parentNode.style.backgroundImage = "url(" + artOf(ch.id) + ")"; });
  }

  /* ---------- word bank ---------- */
  let bankFilter = "all", FREQ = null;
  // measured word frequency (single words only); multi-word expressions show none, since no measured figure exists
  const freqBand = z => z >= 4.5 ? "נפוצה מאוד" : z >= 3.5 ? "נפוצה" : z >= 2.5 ? "פחות נפוצה" : "נדירה";
  function loadFreq() { if (FREQ) return; FREQ = {}; fetch("content/freq.json").then(r => r.ok ? r.json() : null).then(d => { if (d) { FREQ = d.items || {}; if (screen === "bank") showBank(); } }).catch(() => {}); }
  function showBank() {
    loadFreq();
    leave(); screen = "bank"; document.body.classList.remove("in-session");
    const items = St.data.items, all = WP.Content.items;
    const L = id => S.level(items[id]);
    const groups = { all: all.filter(i => L(i.id) >= 1), weak: S.weak(items, 999).map(id => WP.Content.byId[id]), learning: all.filter(i => L(i.id) === 1 || L(i.id) === 2), solid: all.filter(i => L(i.id) >= 3) };
    const list = groups[bankFilter] || groups.all;
    const chip = (k, t) => '<button class="fchip' + (bankFilter === k ? " on" : "") + '" data-act="bankf" data-f="' + k + '">' + t + ' <b>' + groups[k].length + '</b></button>';
    const curCh = (WP.Content.chapters().find(c => c.id === (St.data.profile.focus || "")) || WP.Content.chapters()[0]);
    root().innerHTML = '<div class="home bank5">' +
      '<header class="bank5-h"><canvas class="sc-paint" data-icon="' + curCh.icon + '" aria-hidden="true"></canvas><button class="icon-btn" data-act="home" aria-label="חזרה">' + U.ICON.home + '</button><div><small class="eyebrow5">בנק המילים</small><b>' + groups.all.length + ' מילים וביטויים</b><span>מתוך ' + all.length + ' במסע</span></div></header>' +
      '<div class="fchips">' + chip("all", "הכול") + chip("weak", "חלשות") + chip("learning", "בלמידה") + chip("solid", "יציבות") + '</div>' +
      (list.length ? '<div class="bank">' + list.map(it => '<div class="bw"><button class="play" data-act="bsay" data-id="' + it.id + '" aria-label="השמעה">' + U.ICON.play + '</button><div class="bt"><span class="en">' + U.esc(it.en) + '</span><span class="he">' + U.esc(it.he) + (FREQ && FREQ[it.id] ? '<em class="fq5">' + freqBand(FREQ[it.id]) + '</em>' : '') + '</span></div>' + tri(items[it.id]) + '</div>').join("") + '</div>'
        : '<div class="empty5"><span class="art">' + U.avatar() + '</span><b>' + (bankFilter === "weak" ? "אין כרגע מילים חלשות" : bankFilter === "solid" ? "עוד אין מילים יציבות" : "הבנק עוד ריק") + '</b><span>' + (bankFilter === "weak" ? "כל המילים שלך מחזיקות מעמד. כשמילה תתחיל להחליק, היא תופיע כאן." : bankFilter === "solid" ? "מילה נהיית יציבה כשהיא נזכרת לאורך שלושה ימים ומעלה." : "מילים נכנסות לכאן ברגע שפוגשים אותן בסבב.") + '</span></div>') +
      (groups.weak.length >= 3 ? '<button class="weak-btn" data-act="weak">' + U.ICON.bolt + ' לתרגל את החלשות עכשיו</button>' : '') +
      '<p class="honest-s" style="color:var(--soft)">הסימנים: ז מזהה · ש שליפה מדווחת · ר הרכבה · ה בהקשר, לפי מה שנמדד באפליקציה. שכיחות: נמדדה בקורפוס של אנגלית מדוברת וכתובה (wordfreq, נתונים ברישיון CC BY-SA 4.0, כולל רשימות SUBTLEX של Brysbaert ועמיתיו), רק למילים בודדות, לצורת המילה בכל משמעויותיה. לביטויים לא מוצגת שכיחות, כי אין להם נתון מדוד.</p></div>';
    requestAnimationFrame(() => paintCanvases(root()));
  }

  /* ---------- wardrobe ---------- */
  function showWardrobe(note) {
    const p = St.data.profile, w = U.wardrobe(), owned = (p.wardrobe && p.wardrobe.owned) || [];
    const isOn = x => x.hat ? (w.hat === x.hat && w.hatColor === x.hatColor) : w.scarf === x.scarf;
    const has = x => x.cost === 0 || owned.indexOf(x.id) !== -1;
    closeSheet();
    const sheet = document.createElement("div"); sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="חדר ההלבשה">' +
      '<div class="sheet-h"><b>חדר ההלבשה של מרגו</b><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      '<div class="wr-top"><div class="wr-fig">' + U.figure() + '</div><div><span class="stars dark">' + U.ICON.star + '<b>' + (p.stars || 0) + '</b></span><p class="peek-sub">' + (note || "כוכבים מתשובות נכונות ומשימות יומיות.") + '</p></div></div>' +
      '<div class="wr-grid">' + WARDROBE.map(x => '<button class="wr' + (isOn(x) ? " on" : "") + (has(x) ? "" : " locked") + '" data-act="wear" data-id="' + x.id + '"><span class="sw" style="background:' + (x.hatColor || x.scarf) + '"></span><b>' + x.t + '</b><small>' + (isOn(x) ? "עליה עכשיו" : has(x) ? "ללבוש" : x.cost + " כוכבים") + '</small></button>').join("") + '</div></div>';
    document.body.appendChild(sheet);
  }
  function wear(id) {
    const x = WARDROBE.find(w => w.id === id); if (!x) return;
    const p = St.data.profile, owned = (p.wardrobe && p.wardrobe.owned) || [];
    const buying = x.cost > 0 && owned.indexOf(x.id) === -1;
    if (buying) {
      if ((p.stars || 0) < x.cost) { showWardrobe("חסרים עוד " + (x.cost - (p.stars || 0)) + " כוכבים."); return; }
      St.touchProfile(pp => { pp.stars -= x.cost; pp.wardrobe = Object.assign({ owned: [] }, pp.wardrobe); pp.wardrobe.owned = owned.concat([x.id]); });
      U.tone("unlock");
    } else U.tone("pair");
    St.touchProfile(pp => { pp.wardrobe = Object.assign({ owned: [] }, pp.wardrobe); if (x.hat) { pp.wardrobe.hat = x.hat; pp.wardrobe.hatColor = x.hatColor; } else pp.wardrobe.scarf = x.scarf; });
    if (screen === "home") showHome();
    showWardrobe(buying ? "נפתח: " + x.t + "!" : "");
  }

  /* ---------- settings ---------- */
  function showSettings() {
    const s = St.status, p = St.data.profile;
    const when = s.last ? new Date(s.last).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) : "";
    const statusText = s.mode === "synced" ? "שמור בחשבון Claude שלך" + (when ? " · עודכן " + when : "") : s.mode === "connecting" ? "מתחבר לחשבון..." : s.mode === "error" ? "השמירה לחשבון נכשלה (" + U.esc(s.error) + "). ההתקדמות שמורה במכשיר." : "שמור במכשיר הזה בלבד" + (s.error ? " (" + U.esc(s.error) + ")" : "");
    const sheet = document.createElement("div");
    sheet.className = "sheet-wrap"; sheet.id = "sheet";
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-label="הגדרות">' +
      '<div class="sheet-h"><b>הגדרות וגיבוי</b><button class="icon-btn dark" data-act="closesheet" aria-label="סגירה">✕</button></div>' +
      '<div class="row-s"><span class="sync ' + s.mode + '"><b></b></span><div><b>שמירת התקדמות</b><p>' + statusText + '</p></div></div>' +
      '<div class="grid2"><button class="sbtn" data-act="export">ייצוא גיבוי (JSON)</button><label class="sbtn" for="impfile">ייבוא גיבוי</label><input id="impfile" type="file" accept="application/json,.json" hidden></div>' +
      '<div id="sheetmsg" class="sheetmsg" role="status"></div>' +
      '<div class="snd5"><b>בדיקת שמע</b><div class="grid2"><button class="sbtn" data-act="testbeep">1. צפצוף</button><button class="sbtn" data-act="testsound">2. קול באנגלית</button></div><p class="sndtip">באייפון: אם המתג בצד הטלפון על שקט, או שהווליום נמוך, הקול לא יישמע. כדאי לבדוק את שניהם.</p><p id="sndinfo" class="sndbox">' + soundLine() + '</p></div>' +
      '<div class="grid2"><button class="sbtn" data-act="tsound">צלילים: ' + (p.settings.sound ? "פועלים" : "כבויים") + '</button><button class="sbtn" data-act="tauto">מעבר אחרי תשובה: ' + (p.settings.auto ? "אוטומטי" : "ידני") + '</button><button class="sbtn" data-act="tcalm">אנימציות: ' + (p.settings.calm ? "מופחתות" : "מלאות") + '</button></div>' +
      '<div class="test"><b>כלי בדיקה</b><p>שעון האפליקציה: ' + (p.clock ? "+" + Math.round(p.clock / 86400000) + " ימים" : "רגיל") + '</p><div class="grid2"><button class="sbtn" data-act="skipday">לקפוץ יום קדימה</button><button class="sbtn" data-act="clockreset">שעון רגיל</button></div></div>' +
      '<button class="sbtn danger" data-act="reset">איפוס כל ההתקדמות</button>' +
      '</div>';
    document.body.appendChild(sheet);
    document.getElementById("impfile").addEventListener("change", async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const n = St.importJSON(await f.text()); msg("יובאו " + n + " מילים. ההתקדמות מוזגה."); refresh(); }
      catch (err) { msg(err.message || "הקובץ לא נקרא"); }
    });
  }
  const msg = t => { const m = document.getElementById("sheetmsg"); if (m) m.textContent = t; };
  function soundLine() {
    const v = U.voiceInfo ? U.voiceInfo() : {};
    const eng = v.engine === "rec" ? "הקלטות מוכנות (" + v.rec + " שורות)" : v.rec && !v.engine ? "הקלטות מוכנות (" + v.rec + " שורות, עוד לא נוגנו)" : v.engine === "claude" ? "קול Claude" : v.engine === "device" ? "הקול של המכשיר" : v.claude ? "קול Claude (עוד לא דיבר)" : v.device ? "הקול של המכשיר (עוד לא דיבר)" : "אין קול זמין בתצוגה הזו";
    return eng + (v.device ? " · " + v.voices + " קולות במכשיר" : "") + (v.err ? " · תקלה אחרונה: " + v.err : "") + (St.data.profile.settings.sound ? "" : " · הצלילים כבויים בהגדרות");
  }
  /* M5.5: the camera moves into the valley toward Margo, light swells, and the session opens in the same place */
  function dive(fn) {
    const h = document.querySelector(".h5"); if (!h || document.body.classList.contains("calm")) return fn();
    const w = h.querySelector(".world5"), m = h.querySelector(".hz-margo");
    if (w && m) { const wr = w.getBoundingClientRect(), mr = m.getBoundingClientRect(); w.style.transformOrigin = (mr.left - wr.left + mr.width / 2) + "px " + (mr.top - wr.top + mr.height * .6) + "px"; h.style.setProperty("--mx", (mr.left + mr.width / 2) + "px"); h.style.setProperty("--my", (mr.top + mr.height * .5) + "px"); }
    h.classList.add("dive"); setTimeout(() => { document.body.classList.add("arrive"); fn(); setTimeout(() => document.body.classList.remove("arrive"), 900); }, 560);
  }
  function closeSheet() { const s = document.getElementById("sheet"); if (s) s.remove(); }
  function refresh() { closeSheet(); if (screen === "home") showHome(); showSettings(); }
  async function doExport() {
    const json = St.exportJSON(), name = "wordplay-backup-" + St.dayKey(Date.now()) + ".json";
    let dl = null; try { if (window.claude && window.claude.use) dl = await window.claude.use("downloads"); } catch (e) {}
    if (dl) { try { await dl.save({ filename: name, data: json }); msg("הגיבוי נשמר."); return; } catch (e) { if (e && e.code === "declined") { msg("השמירה בוטלה."); return; } } }
    const m = document.getElementById("sheetmsg");
    m.innerHTML = '<p>אי אפשר לשמור קובץ בתצוגה הזו. אפשר להעתיק את הגיבוי:</p><textarea id="bk" readonly rows="4"></textarea><button class="sbtn" data-act="copybk">העתקה</button>';
    document.getElementById("bk").value = json;
  }

  /* ---------- input ---------- */
  let resetArmed = 0;
  function onClick(e) {
    const b = e.target.closest("[data-act]");
    if (!b) { if (e.target.id === "sheet") closeSheet(); return; }
    const a = b.dataset.act;
    if (a === "go") { U.tone("tap"); dive(() => startSession(false)); }
    else if (a === "more") startSession(false);
    else if (a === "free") { U.tone("tap"); if (screen === "home") dive(() => startSession(false, false, "free")); else startSession(false, false, "free"); }
    else if (a === "mode") { St.touchProfile(p => p.mode = b.dataset.m); U.tone("tap"); showHome(); }
    else if (a === "focusoff") { St.touchProfile(p => p.focus = null); closeSheet(); toast("מילים חדשות יגיעו שוב לפי ההמלצה האוטומטית."); showHome(); }
    else if (a === "home" && screen === "session" && WP.Session.endNow && WP.Session.endNow()) {}
    else if (a === "home") showHome();
    else if (a === "settings") showSettings();
        else if (a === "peek") showPeek(b.dataset.stage);
    else if (a === "weak") { U.tone("tap"); dive(() => startSession(false, true)); }
    else if (a === "bank") showBank();
    else if (a === "quests") showQuests();
    else if (a === "focus") { const ch = WP.Content.chapters().find(c => c.id === b.dataset.ch); St.touchProfile(p => p.focus = b.dataset.ch); closeSheet(); toast("מילים חדשות יגיעו עכשיו מ\"" + (ch ? ch.title : "") + "\". החזרות ממשיכות כרגיל."); showHome(); }
    else if (a === "progress") showProgress();
    else if (a === "journal") showJournal();
    else if (a === "map") { mapIdx = null; showMap(); }
    else if (a === "maptrack") { mapIdx = 0; showMap(b.dataset.t || null); }
    else if (a === "mapch") { const t = WP.Adapt ? WP.Adapt.track(b.dataset.ch) : null; const l = WP.Content.chapters().filter(c => !t || WP.Adapt.track(c.id) === t); mapIdx = Math.max(0, l.findIndex(c => c.id === b.dataset.ch)); showMap(t); }
    else if (a === "mapnav") { const n = WP.Content.chapters().filter(c => !showMap.track || WP.Adapt.track(c.id) === showMap.track).length; mapIdx = (mapIdx + (+b.dataset.d) + n) % n; showMap(showMap.track); }
    else if (a === "mapgo") { St.touchProfile(p => p.focus = b.dataset.ch); U.tone("tap"); startSession(false); }
    else if (a === "chapter") showChapter(b.dataset.ch);
    else if (a === "focuscur") { if (world && world.focusOn) world.focusOn(homeCur); }
    else if (a === "tcalm") { St.touchProfile(p => p.settings.calm = !p.settings.calm); applyCalm(); refresh(); }
    else if (a === "bankf") { bankFilter = b.dataset.f; showBank(); }
    else if (a === "bsay") U.say([WP.Content.byId[b.dataset.id].en, WP.Content.byId[b.dataset.id].plain], .9);
    else if (a === "wardrobe") showWardrobe();
    else if (a === "wear") wear(b.dataset.id);
    else if (a === "closesheet") closeSheet();
    else if (a === "export") doExport();
    else if (a === "copybk") { const t = document.getElementById("bk"); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => msg("הועתק."), () => {}); }
    else if (a === "testbeep") { const el = document.getElementById("sndinfo"); try { const sr = 22050, n = sr * .6, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf); const w = (o, t) => { for (let k = 0; k < t.length; k++) v.setUint8(o + k, t.charCodeAt(k)); }; w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true); for (let k = 0; k < n; k++) v.setInt16(44 + k * 2, Math.sin(k / sr * 2 * Math.PI * 660) * 12000 * Math.min(1, (n - k) / 2000), true); const au = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))); au.play().then(() => { if (el) el.textContent = "צפצוף נוגן. " + soundLine(); }, e => { if (el) el.textContent = "הצפצוף נחסם (" + (e && e.name || "שגיאה") + "). " + soundLine(); }); } catch (e) { if (el) el.textContent = "צפצוף: " + e.message; } }
    else if (a === "testsound") { U.say("This is a sound check. If you can hear me, everything works.", .95); const el = document.getElementById("sndinfo"); if (el) { el.textContent = "מנגנת..."; setTimeout(() => { el.textContent = soundLine(); }, 3500); } }
    else if (a === "tsound") { St.touchProfile(p => p.settings.sound = !p.settings.sound); refresh(); }
    else if (a === "tauto") { St.touchProfile(p => p.settings.auto = !p.settings.auto); refresh(); }
    else if (a === "skipday") { St.touchProfile(p => p.clock = (p.clock || 0) + 86400000); refresh(); }
    else if (a === "clockreset") { St.touchProfile(p => p.clock = 0); refresh(); }
    else if (a === "reset") {
      if (Date.now() - resetArmed < 4000) { St.reset(); resetArmed = 0; closeSheet(); showHome(); }
      else { resetArmed = Date.now(); b.textContent = "בטוחה? לחיצה נוספת תמחק הכול"; }
    }
    else if (a === "host") U.quip("tap", "h", true);
    else if (screen === "session") WP.Session.act(a, b);
  }
})(window.WP = window.WP || {});
