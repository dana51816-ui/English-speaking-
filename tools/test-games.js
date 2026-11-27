// Unit tests for app-m55/js/games.js: the three new games join the review cycle without taking evidence away.
// Run: node tools/test-games.js
const path = require("path"), fs = require("fs"), root = path.join(__dirname, "..");
global.window = { WP: {} }; const WP = global.window.WP;
const load = f => eval(fs.readFileSync(path.join(root, f), "utf8").replace("(window.WP = window.WP || {})", "(WP)"));
let next = "pick";
WP.Ex = { capable: () => ["listen", "recall", "pick", "reverse", "gap"], choose: (task) => { if (task.forceThink) { task.think = true; return "reverse"; } return next; } };
const full = { id: "a", en: "x y", conv: { lines: [{ who: "them", t: "hi" }, { who: "me", t: "{x y} now" }] }, say: { sit: "ש", opts: [{ t: "a", ok: true }, { t: "b" }, { t: "c" }] }, lu: { lines: [{ v: "a", t: "x" }], q: "ש", opts: ["א", "ב", "ג"], ok: 0 } };
const none = { id: "b", en: "z" };
WP.Content = { byId: { a: full, b: none } };
load("app-m55/js/games.js");
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log("FAIL:", n); } };
t("capable adds games only with data", WP.Ex.capable(full).filter(x => ["conv", "say", "lu"].includes(x)).length === 3 && !WP.Ex.capable(none).some(x => ["conv", "say", "lu"].includes(x)));
WP.Games.P = 1;
t("a review of an item with data can become a game", ["conv", "say", "lu"].includes(WP.Ex.choose({ kind: "review", id: "a" }, {}, "pick")));
t("a think-first recall task is never replaced", WP.Ex.choose({ kind: "review", id: "a", forceThink: true }, {}, null) === "reverse");
next = "build"; t("the phrase builder is never replaced", WP.Ex.choose({ kind: "review", id: "a" }, {}, null) === "build"); next = "pick";
t("new words in their first check are not turned into games", WP.Ex.choose({ kind: "check", stage: 1, id: "a" }, {}, null) === "pick");
t("never the same game twice in a row", WP.Ex.choose({ kind: "review", id: "a" }, { tr: { say: [1, 1], lu: [1, 1] } }, "conv") !== "conv");
t("the least-met game comes first", WP.Ex.choose({ kind: "review", id: "a" }, { tr: { conv: [3, 3], say: [2, 2] } }, "pick") === "lu");
t("items without data stay as they were", WP.Ex.choose({ kind: "review", id: "b" }, {}, null) === "pick");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
