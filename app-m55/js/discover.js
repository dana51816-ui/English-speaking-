/* WORDPLAY discoveries (M5.5): the world changes only when knowledge really grows.
   Per chapter, three discoveries, each tied to a measured condition:
     meet   a character from the valley appears: the chapter's first stage passes the bar (as for unlocking)
     find   a hidden object appears in the valley: 8 words of the chapter recalled or assembled (two days each)
     glow   the valley lights up at evening and a painted postcard joins the journal: 16 words stable 21+ days
   Nothing here is earned by points, speed or time spent. Found discoveries are kept in profile.found (additive). */
(function (WP) {
  "use strict";
  const D = WP.Discover = {};
  const S = WP.Sched;
  const ML = st => WP.Mem ? WP.Mem.levels(st) : { rec: S.level(st) >= 2, rcl: S.level(st) >= 3, asm: false };
  D.OBJ = {
    c1: ["מפתח למשרד הפינתי", "key"], c2: ["כרטיס לקולנוע של הקיץ", "ticket"], c3: ["עט החתימה של העסקה", "pen"], c4: ["קלאפר מהסט", "clap"],
    c5: ["כרטיס עלייה ישן", "ticket"], c6: ["מכתב שלא נשלח", "letter"], c7: ["המטבע הראשון של העסק", "coin"], c8: ["טלפון חוגה ישן", "phone"],
    c9: ["מדליית הריצה", "medal"], c10: ["הספל של ליאו", "mug"], c11: ["שלט 'מדברת עכשיו'", "sign"], c12: ["פנקס המשוב", "note"],
    c13: ["כוס תה שעוד חמה", "mug"], c14: ["מתכון סודי בכתב יד", "letter"], c15: ["מרכאות מזהב", "quote"], c16: ["זכוכית מגדלת", "lens"], c17: ["נורת 'בשידור'", "sign"]
  };
  D.objSVG = function (kind, cls) {
    const g = {
      key: '<circle cx="9" cy="12" r="5" fill="none" stroke="#E8B44C" stroke-width="2.4"/><path d="M14 12h9M19 12v4M22 12v3" stroke="#E8B44C" stroke-width="2.4" stroke-linecap="round"/>',
      ticket: '<path d="M3 7h20v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" fill="#E8B44C"/><path d="M15 8v10" stroke="#9A6B12" stroke-dasharray="1.6 1.6"/>',
      pen: '<path d="M5 21l2-6L18 4l3 3L10 18z" fill="#E8B44C"/><path d="M5 21l2-6 4 4z" fill="#9A6B12"/>',
      clap: '<rect x="3" y="10" width="20" height="11" rx="1.5" fill="#2A211D"/><path d="M3 10l18-5 1.5 4.5L4.5 14z" fill="#E8B44C"/>',
      letter: '<rect x="3" y="6" width="20" height="14" rx="1.5" fill="#F3E3C4"/><path d="M3 7l10 7 10-7" fill="none" stroke="#B4532F" stroke-width="1.8"/>',
      coin: '<circle cx="13" cy="13" r="9" fill="#E8B44C"/><circle cx="13" cy="13" r="6" fill="none" stroke="#9A6B12" stroke-width="1.5"/>',
      phone: '<rect x="4" y="9" width="18" height="12" rx="3" fill="#B4532F"/><circle cx="13" cy="15" r="3.5" fill="#F3E3C4"/><path d="M6 9q7-6 14 0" fill="none" stroke="#2A211D" stroke-width="2"/>',
      medal: '<path d="M8 3h4l2 6h-4zM18 3h-4l-2 6h4z" fill="#B4532F"/><circle cx="13" cy="16" r="6" fill="#E8B44C"/>',
      mug: '<path d="M5 9h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="#E8D9BF"/><path d="M17 11h2a2.5 2.5 0 0 1 0 5h-2" fill="none" stroke="#E8D9BF" stroke-width="2"/><path d="M9 3c0 2 2 2 2 4M13 3c0 2 2 2 2 4" stroke="#F6EEDF" stroke-width="1.4" fill="none" opacity=".8"/>',
      sign: '<rect x="3" y="7" width="20" height="10" rx="2" fill="#C9405F"/><circle cx="7.5" cy="12" r="2" fill="#FFE3A6"/><path d="M11 12h9" stroke="#FFE3A6" stroke-width="2"/>',
      note: '<rect x="5" y="3" width="16" height="20" rx="1.5" fill="#F3E3C4"/><path d="M8 8h10M8 12h10M8 16h6" stroke="#6E4B3A" stroke-width="1.5"/>',
      quote: '<path d="M5 18c0-6 2-9 6-11l1 1.6C9.6 10 9 11.6 9 13h3v5zM14 18c0-6 2-9 6-11l1 1.6c-2.4 1.4-3 3-3 4.4h3v5z" fill="#E8B44C"/>',
      lens: '<circle cx="11" cy="11" r="6.5" fill="rgba(159,195,214,.5)" stroke="#E8B44C" stroke-width="2.4"/><path d="M16 16l6 6" stroke="#6E4B3A" stroke-width="3" stroke-linecap="round"/>'
    }[kind] || "";
    return '<svg class="obj ' + (cls || "") + '" viewBox="0 0 26 26" aria-hidden="true">' + g + '</svg>';
  };

  const chItems = ch => WP.Content.stages.filter(s => s.chapter === ch).flatMap(s => s.items);
  D.chapterState = function (ch, items) {
    const st1 = WP.Content.stages.find(s => s.chapter === ch && s.inChapter === 0), ids = chItems(ch);
    const recalled = ids.filter(id => { const L = ML(items[id]); return L.rcl || L.asm; }).length;
    const stable = ids.filter(id => items[id] && items[id].s !== "new" && items[id].ivl >= 21).length;
    return { meet: !!(st1 && S.meets(st1, items)), find: recalled >= 8, glow: stable >= 16, recalled, stable, total: ids.length };
  };
  D.list = function () {
    const out = [];
    WP.Content.chapters().forEach(ch => {
      const who = WP.UI.castFor(ch.icon)[0], P = WP.UI.CAST[who] || {};
      out.push({ id: ch.id + ":meet", kind: "meet", ch: ch.id, who, title: "פגשת את " + P.n, sub: ch.title, cond: "השלב הראשון בפרק עובר את הרף" });
      out.push({ id: ch.id + ":find", kind: "find", ch: ch.id, obj: (D.OBJ[ch.id] || ["חפץ נסתר", "coin"])[1], title: (D.OBJ[ch.id] || ["חפץ נסתר"])[0], sub: ch.title, cond: "8 מילים בפרק נשלפו או הורכבו, כל אחת בשני ימים" });
      out.push({ id: ch.id + ":glow", kind: "glow", ch: ch.id, icon: ch.icon, title: "גלויה מ" + ch.title, sub: WP.Horizons.palette(ch.icon).hour, cond: "16 מילים בפרק יציבות שלושה שבועות ומעלה" });
    });
    return out;
  };
  D.state = function (items) { const st = {}; WP.Content.chapters().forEach(ch => { const c = D.chapterState(ch.id, items); st[ch.id + ":meet"] = c.meet; st[ch.id + ":find"] = c.find; st[ch.id + ":glow"] = c.glow; }); return st; };
  /* records new discoveries, returns them (for the end-of-session moment) */
  D.sync = function (profile, items) {
    const st = D.state(items), found = profile.found = profile.found || {}, fresh = [];
    D.list().forEach(d => { if (st[d.id] && !found[d.id]) { found[d.id] = WP.Store.now(); fresh.push(d); } });
    return fresh;
  };
})(window.WP = window.WP || {});
