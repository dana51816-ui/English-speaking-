// ניקוד בטרקוטה: שכבה תחתונה עם ניקוד בצבע מבטא, ומעליה האותיות בלבד
document.querySelectorAll('.nk').forEach(el=>{
  const t=el.textContent.trim(), bare=t.replace(/[֑-ׇ]/g,'');
  el.innerHTML=`<span class="nk-a">${t}</span><span class="nk-b">${bare}</span>`;
});
