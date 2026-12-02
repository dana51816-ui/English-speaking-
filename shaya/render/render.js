// node render.js <out-dir> <file.html>...  -> PNG לכל עמוד (<name>-<n>.png) + PDF אחד לכל קובץ
const {chromium}=require('playwright');const path=require('path');
(async()=>{const [out,...files]=process.argv.slice(2);const b=await chromium.launch();
for(const f of files){const p=await b.newPage({viewport:{width:900,height:1200},deviceScaleFactor:2});
 await p.goto('file://'+path.resolve(f));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
 const name=path.basename(f,'.html');const pages=await p.locator('.page').all();
 for(let i=0;i<pages.length;i++) await pages[i].screenshot({path:path.join(out,pages.length>1?`${name}-${i+1}.png`:`${name}.png`)});
 const pw=await p.evaluate(()=>{const e=document.querySelector('.page');return [e.offsetWidth,e.offsetHeight]});
 if(!process.env.NOPDF) await p.pdf({path:path.join(out,name+'.pdf'),width:pw[0]+'px',height:pw[1]+'px',printBackground:true,preferCSSPageSize:false});
 await p.close();}
await b.close();})();
