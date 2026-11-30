/* زر "حمّل الفيلم للعمل بدون إنترنت" (على الاستضافة فقط) */
(function(){
  if(!/^https?:/.test(location.protocol)||!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').catch(function(){});
  var b=document.createElement('button'); b.type='button'; b.id='offlineBtn';
  b.textContent='⬇ حمّل الفيلم للعمل بدون إنترنت';
  b.style.cssText='position:fixed;left:12px;bottom:12px;z-index:9999;background:#1a1a2e;color:#f1d28a;border:1px solid #c9a24a;border-radius:10px;padding:8px 14px;font:600 14px Cairo,Tahoma,sans-serif;cursor:pointer;opacity:.92';
  document.addEventListener('DOMContentLoaded',function(){ document.body.appendChild(b); });
  if(document.readyState!=='loading') document.body.appendChild(b);
  var FONTS=['assets/fonts/amiri-J7aRnpd8CGxB.ttf','assets/fonts/amiri-J7acnpd8CGxB.ttf','assets/fonts/cairo-400.ttf','assets/fonts/cairo-600.ttf','assets/fonts/cairo-700.ttf'];
  function list(){
    var u=['./','index.html','css/style.css','js/app.js','js/player.js','js/progress.js','js/questions.js','js/offline.js','data/scenes.js','data/questions.js','assets/images/hero.jpg','assets/images/intro-backdrop.jpg'].concat(FONTS);
    var S=(window.FILM_DATA&&FILM_DATA.scenes)||[];
    S.forEach(function(s){ u.push('assets/images/scenes/'+s.id+'.jpg'); u.push(s.file); });
    return u;
  }
  b.onclick=function(){
    if(!navigator.serviceWorker.controller){ b.textContent='حدّث الصفحة مرة واحدة ثم اضغط تاني'; return; }
    var mc=new MessageChannel(); b.disabled=true; b.textContent='جاري التحميل 0%';
    mc.port1.onmessage=function(ev){ var d=ev.data;
      if(d.finished){ b.textContent=d.fail?('اكتمل مع '+d.fail+' ملف ناقص، اضغط تاني'):'✔ جاهز بدون إنترنت'; b.disabled=!d.fail?true:false; }
      else b.textContent='جاري التحميل '+Math.round(100*d.done/d.total)+'%'; };
    navigator.serviceWorker.controller.postMessage({type:'precache',urls:list()},[mc.port2]);
  };
})();
