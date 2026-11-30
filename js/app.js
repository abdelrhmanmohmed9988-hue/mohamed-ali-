/* التنقل بين الشاشات + منطق الفيلم والأسئلة والنتيجة */
(function(){
  var D=window.FILM_DATA, S=D.scenes, CH=D.chapters, M=D.meta;
  var $=function(id){return document.getElementById(id);};
  var retry=null;            // السؤال المنتظر إعادة طرحه بعد إعادة المشهد
  var producedCount=null;

  function show(id){
    document.querySelectorAll('.screen').forEach(function(s){s.classList.toggle('active',s.id===id);});
    window.scrollTo(0,0);
    if(id!=='player') Player.active&&Player.close();
    $('drawer').classList.add('hidden');
    if(id==='home') refreshHome();
  }

  /* ---------- الافتتاحية ---------- */
  var introVideo=$('introVideo'), introMusicTried=false;
  function startMusicOnGesture(){
    var a=$('music'); if(a.readyState>0||a.networkState!==3){ a.play().catch(function(){}); }
  }
  function introSequence(){
    var seq=[['iLabel',600],['iName',2400],['iTitle',9000],['startBtn',11500]];
    seq.forEach(function(p){ setTimeout(function(){ $(p[0]).classList.add('show'); },p[1]); });
    introVideo.src='assets/videos/intro/intro.mp4';
    introVideo.addEventListener('loadeddata',function(){ introVideo.classList.add('on'); $('introImg').style.display='none'; introVideo.play().catch(function(){}); });
    introVideo.addEventListener('error',function(){ introVideo.classList.remove('on'); });
    document.addEventListener('pointerdown',function f(){ var a=$('music'); a.volume=.25; a.play().catch(function(){}); document.removeEventListener('pointerdown',f); },{once:true});
  }
  $('startBtn').onclick=function(){ $('music').pause(); show('home'); };

  /* ---------- الرئيسية ---------- */
  function overallPct(){
    var st=Progress.get(), n=0; S.forEach(function(s){ if(st.watched[s.id]) n++; });
    return Math.round(100*n/S.length);
  }
  function refreshHome(){
    var st=Progress.get();
    $('homeTitle').textContent=M.title;
    $('fDur').textContent='≈ '+Math.round(M.targetMinutes*10)/10+' دقيقة'; $('fCh').textContent=CH.length; $('fSc').textContent=S.length; $('fQ').textContent=Questions.all.length;
    var p=overallPct(); $('homePct').textContent=p+'%'; $('homeBar').style.width=p+'%';
    $('btnResume').style.display=(st.started&&!st.finished)?'':'none';
    $('btnStart').textContent=st.started?'إعادة البدء من أول الفيلم':'بدء الفيلم';
    $('studentName').value=st.name||'';
    var el=$('clipStatus'); el.textContent='جارٍ فحص المقاطع المنتجة...';
    Player.status().then(function(n){
      producedCount=n;
      var mins=Math.round(S.reduce(function(a,s){return a;},0));
      if(n===0) el.textContent='تنبيه: لم تُضف مقاطع الفيديو بعد (0 من '+S.length+'). أي مشهد غير منتج يُعرض كبطاقة معاينة نصية بمدة المشهد المقترحة، ولا يُعد فيديو. أضف الملفات في assets/videos ثم حدّث الصفحة.';
      else if(n<S.length) el.textContent='المقاطع المنتجة: '+n+' من '+S.length+'. المشاهد الباقية تُعرض كبطاقة معاينة نصية إلى أن تُضاف.';
      else el.textContent='كل المقاطع ('+n+' من '+S.length+') موجودة.';
    });
  }
  $('studentName').addEventListener('input',function(){ Progress.get().name=this.value.trim(); Progress.save(); });
  $('btnStart').onclick=function(){
    if(Progress.hasStarted() && !confirm('سيبدأ الفيلم من أوله، وتبقى نقاطك وإجاباتك محفوظة. هل تريد المتابعة؟')) return;
    var st=Progress.get(); st.scene=0; st.t=0; st.finished=false; Progress.save();
    openPlayer(0,0,true);
  };
  $('btnResume').onclick=function(){ var st=Progress.get(); openPlayer(st.scene,st.t,true); };
  $('btnChapters').onclick=function(){ openPlayer(Progress.get().scene,Progress.get().t,false).then(function(){ openDrawer(); }); };
  $('btnReview').onclick=function(){ renderReview(); show('review'); };
  $('resetLink').onclick=function(e){ e.preventDefault(); if(confirm('سيتم مسح التقدم والنقاط والإجابات. متأكد؟')){ Progress.reset(true); refreshHome(); } };

  function openPlayer(i,t,auto){ show('player'); return Player.open(i,t,auto); }
  $('pHome').onclick=function(){ show('home'); };
  $('pChapters').onclick=function(){ openDrawer(); };

  /* ---------- قائمة الفصول ---------- */
  function openDrawer(){
    var st=Progress.get(), cur=Player.current(), h='';
    CH.forEach(function(c){
      var qs=Questions.chapterStats(c.id);
      h+='<div class="d-ch"><span>'+c.label+': '+c.title+'</span><span>'+(st.medals.indexOf(c.id)>=0?'🏅':'')+'</span></div>';
      S.filter(function(s){return s.chapter===c.id;}).forEach(function(s){
        h+='<button class="d-sc'+(s.index-1===cur?' cur':'')+'" data-i="'+(s.index-1)+'"><span class="n">'+s.index+'</span><span>'+s.title+'</span><span class="st">'+(st.watched[s.id]?'✓ '+(st.preview[s.id]?'معاينة':'شوهد'):'')+'</span></button>';
      });
    });
    $('drawerBody').innerHTML=h;
    $('drawerBody').querySelectorAll('.d-sc').forEach(function(b){ b.onclick=function(){ $('drawer').classList.add('hidden'); retry=null; Player.load(+b.dataset.i,0,true,{noSkip:true}); }; });
    $('drawer').classList.remove('hidden');
  }
  $('drawerClose').onclick=function(){ $('drawer').classList.add('hidden'); };

  /* ---------- منطق نهاية المشهد والأسئلة ---------- */
  function afterQuestion(res,q){
    if(res==='retry'){ retry=q; Player.load(q.replayScene-1,0,true,{noSkip:true}); }
    else { retry=null; goNext(q.afterScene-1); }
  }
  function goNext(i){
    if(i>=S.length-1){ finish(); return; }
    Progress.position(i+1,0);
    Player.load(i+1,0,true);
  }
  function checkMedals(){
    var st=Progress.get();
    CH.forEach(function(c){
      var all=S.filter(function(s){return s.chapter===c.id;}).every(function(s){return st.watched[s.id];});
      if(all && st.medals.indexOf(c.id)<0){ st.medals.push(c.id); Progress.save(); toast('ميدالية جديدة: '+c.label+' 🏅'); }
    });
  }
  function toast(msg){
    var t=document.createElement('div'); t.textContent=msg;
    t.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#d8ad5c;color:#241405;padding:.5em 1.2em;border-radius:20px;z-index:99;font-weight:700';
    document.body.appendChild(t); setTimeout(function(){t.remove();},3500);
  }
  function onSceneEnd(i){
    var n=i+1;
    checkMedals();
    if(retry){ var q=retry; Questions.show(q,function(r){afterQuestion(r,q);}); return; }
    var q2=Questions.forScene(n);
    if(q2 && !Questions.isDone(q2)){ Questions.show(q2,function(r){afterQuestion(r,q2);}); return; }
    goNext(i);
  }

  /* ---------- الختام ---------- */
  function finish(){
    var st=Progress.get(); st.finished=true; st.scene=0; st.t=0; Progress.save(); checkMedals();
    show('end');
    var correct=0; Questions.all.forEach(function(q){var a=st.answers[q.id]; if(a&&a.first) correct++;});
    var seen=0,prev=0; S.forEach(function(s){ if(st.watched[s.id]) seen++; if(st.preview[s.id]) prev++; });
    var doneCh=CH.filter(function(c){return st.medals.indexOf(c.id)>=0;}).length;
    $('endName').textContent=st.name?('الطالب: '+st.name):'';
    var facts=[['مدة المشاهدة',Player.fmt(st.watchSec)],['الفصول المكتملة',doneCh+' من '+CH.length],['النتيجة النهائية',st.points+' من '+Questions.maxPoints()],['إجابات صحيحة من أول مرة',correct+' من '+Questions.all.length]];
    $('endFacts').innerHTML=facts.map(function(f){return '<li><b>'+f[1]+'</b><span>'+f[0]+'</span></li>';}).join('');
    var m=CH.filter(function(c){return st.medals.indexOf(c.id)>=0;}).map(function(c){return '<span class="medal">🏅 '+c.label+'</span>';}).join('');
    var note=prev?'<p class="notice">ملاحظة: '+prev+' من المشاهد عُرضت كمعاينة نصية لأن مقاطعها لم تُنتج بعد.</p>':'';
    $('endMedals').innerHTML=(m||'لا ميداليات بعد')+note;
  }
  $('endRestart').onclick=function(){ var st=Progress.get(); st.watched={}; st.preview={}; st.medals=[]; st.finished=false; st.watchSec=0; Progress.position(0,0); openPlayer(0,0,true); };
  $('endReview').onclick=function(){ renderReview(); show('review'); };
  $('rBack').onclick=function(){ show('home'); };

  /* ---------- المراجعة ---------- */
  function renderReview(){
    var st=Progress.get();
    var rows=CH.map(function(c){
      var q=Questions.chapterStats(c.id), seen=S.filter(function(s){return s.chapter===c.id&&st.watched[s.id];}).length, tot=S.filter(function(s){return s.chapter===c.id;}).length;
      return '<tr><td>'+c.label+': '+c.title+'</td><td>'+seen+'/'+tot+'</td><td>'+q.first+'/'+q.total+'</td><td>'+(q.stars?'★'.repeat(q.stars)+'☆'.repeat(3-q.stars):'-')+'</td><td>'+(st.medals.indexOf(c.id)>=0?'🏅':'-')+'</td></tr>';
    }).join('');
    $('reportBox').innerHTML='<h2>تقرير الأداء</h2><p>النقاط: <b>'+st.points+'</b> من '+Questions.maxPoints()+'. النقاط وسيلة للتشجيع فقط، والأهم أن تفهم الدرس.</p><table><tr><th>الفصل</th><th>مشاهد شوهدت</th><th>صحيح من أول مرة</th><th>النجوم</th><th>ميدالية</th></tr>'+rows+'</table>';
    $('reviewQs').innerHTML=Questions.all.map(function(q,i){
      var a=st.answers[q.id], tag=a&&a.done?(a.first?'صحيح من أول مرة':'صحيح بعد إعادة'):'لم تُجب بعد';
      return '<div class="rq"><span class="tag">'+tag+'</span><b>س'+(i+1)+':</b> '+q.text+'<div class="ans">الإجابة: '+q.choices[q.correct]+'</div><div>'+q.explanation+'</div></div>';
    }).join('');
    $('reviewCh').innerHTML=CH.map(function(c){
      return '<h3>'+c.label+': '+c.title+'</h3><ul>'+S.filter(function(s){return s.chapter===c.id;}).map(function(s){return '<li><b>'+s.title+':</b> '+s.teaching+'</li>';}).join('')+'</ul>';
    }).join('');
  }

  /* ---------- تشغيل ---------- */
  Player.init({onSceneEnd:onSceneEnd,onSkip:function(i){ if(i>=S.length-1){ finish(); } else Player.load(i+1,0,true); }});
  refreshHome(); introSequence();
  window.__app={show:show,finish:finish};
})();
