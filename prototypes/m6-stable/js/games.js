/* WORDPLAY games (M5.5): three exercise types that live inside the review cycle.
     conv  Complete the Conversation: a short exchange with one of the cast; one line is missing a phrase.
     say   What Would You Say?: a real situation, three replies in English that differ in meaning or tone.
     lu    Listen & Understand: a line or a short exchange is heard with no text; the question is about meaning or intent.
   They run only for items that carry their data, only on delayed checks (a review, or a check later in the session),
   and they never replace a recall task (think first) or the phrase builder, so the knowledge levels keep their evidence.
   An answer counts like any choice among options: recognition evidence, scheduled by the same engine.
   Removing this file removes the three games and nothing else. */
(function (WP) {
  "use strict";
  const G = WP.Games = { P: .55 };
  G.TYPES = ["conv", "say", "lu"];
  G.has = (item, t) => !!item && (t === "conv" ? !!(item.conv && item.conv.lines && item.conv.lines.some(l => /\{[^}]+\}/.test(l.t))) : t === "say" ? !!(item.say && item.say.opts && item.say.opts.length >= 3) : t === "lu" ? !!(item.lu && item.lu.lines && item.lu.opts) : false);
  G.any = item => G.TYPES.some(t => G.has(item, t));

  const capable0 = WP.Ex.capable;
  WP.Ex.capable = item => { const c = capable0(item); G.TYPES.forEach(t => { if (G.has(item, t)) c.push(t); }); return c; };

  const choose0 = WP.Ex.choose;
  WP.Ex.choose = function (task, st, prevType) {
    const t = choose0(task, st, prevType), item = WP.Content.byId[task.id];
    if (!item || task.think || t === "build" || t === "scene") return t;
    const delayed = task.kind === "review" || (task.kind === "check" && task.stage === 2);
    if (!delayed) return t;
    const opts = G.TYPES.filter(g => G.has(item, g) && g !== prevType && g !== task.lastType);
    if (!opts.length || Math.random() > G.P) return t;
    // the game this word has met least
    const n = g => (st && st.tr && st.tr[g] ? st.tr[g][1] : 0);
    opts.sort((a, b) => n(a) - n(b) || Math.random() - .5);
    return opts[0];
  };
})(window.WP = window.WP || {});
