// שימוש: node render.js <out-dir> <file.html>...
const {chromium}=require('playwright');const path=require('path');
(async()=>{const [out,...files]=process.argv.slice(2);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:794,height:1123},deviceScaleFactor:2});
for(const f of files){await p.goto('file://'+path.resolve(f));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);
 await p.locator('.page').first().screenshot({path:path.join(out,path.basename(f,'.html')+'.png')});}
await b.close();})();
