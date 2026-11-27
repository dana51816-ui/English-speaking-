// Applies a sentence batch (tools/content/enrich-*.json) to the test build's content.
// Reads the item files from app-m5/content when present, else app/content, and writes them to app-m5/content,
// so the main link's content (app/content) is untouched. Refuses a sentence whose answer form differs from the
// item's existing gap answer (the distractors are written for that form).
// Run: node tools/apply-enrich.js tools/content/enrich-b1.json
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const batch = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const course = JSON.parse(fs.readFileSync(path.join(root, "app-m5/content/course.json"), "utf8"));
let added = 0, refused = [];
const left = new Set(Object.keys(batch.items));
for (const f of course.itemFiles) {
  const src = fs.existsSync(path.join(root, "app-m5/content", f)) ? path.join(root, "app-m5/content", f) : path.join(root, "app/content", f);
  const data = JSON.parse(fs.readFileSync(src, "utf8")); let touched = false;
  for (const it of data.items) {
    const add = batch.items[it.id]; if (!add) continue; left.delete(it.id);
    const form = it.examples[0].s.match(/\{([^}]+)\}/)[1];
    for (const ex of add) {
      const m = ex.s.match(/\{([^}]+)\}/);
      if (!m || m[1] !== form) { refused.push(it.id + ": '" + (m && m[1]) + "' ≠ '" + form + "'"); continue; }
      if (it.examples.some(e => e.s === ex.s)) continue;
      it.examples.push({ s: ex.s, d: ex.d }); added++; touched = true;
    }
  }
  if (touched || src.includes("app-m5")) fs.writeFileSync(path.join(root, "app-m5/content", f), JSON.stringify(data, null, 1) + "\n");
}
console.log(JSON.stringify({ added, refused, notFound: [...left] }, null, 1));
