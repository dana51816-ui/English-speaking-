// Merges game data (conv / say / lu) from a batch file into the test build's item files.
// Run: node tools/apply-games.js tools/content/games-c10.json [contentDir=app-m55/content]
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const batch = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), dir = path.join(root, process.argv[3] || "app-m55/content");
const course = JSON.parse(fs.readFileSync(path.join(dir, "course.json"), "utf8"));
const left = new Set(Object.keys(batch.items)); let n = 0;
for (const f of course.itemFiles) {
  const p = fs.existsSync(path.join(dir, f)) ? path.join(dir, f) : path.join(root, "app/content", f);
  const data = JSON.parse(fs.readFileSync(p, "utf8")); let touched = false;
  for (const it of data.items) { const g = batch.items[it.id]; if (!g) continue; left.delete(it.id); ["conv", "say", "lu"].forEach(k => { if (g[k]) { it[k] = g[k]; n++; touched = true; } }); }
  if (touched) fs.writeFileSync(path.join(dir, f), JSON.stringify(data, null, 1) + "\n");
}
console.log(JSON.stringify({ added: n, notFound: [...left] }));
