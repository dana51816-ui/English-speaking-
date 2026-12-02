// מחליף מציין מקום בצילום/לוגו אמיתי אם הקובץ קיים ב-assets
document.querySelectorAll('.photo[data-src]').forEach(el=>{
  const img=new Image();img.alt='';
  img.onload=()=>{el.prepend(img);el.classList.add('loaded')};
  img.src=el.dataset.src;
  if(el.dataset.pos) img.style.objectPosition=el.dataset.pos;
});
document.querySelectorAll('.logo[data-src]').forEach(el=>{
  const img=new Image();img.alt='שַׁיָּה - הורות בגישה אחרת';
  img.onload=()=>{el.innerHTML='';img.style.width=el.dataset.w||'200px';el.append(img)};
  img.src=el.dataset.src;
});
