/* مشغل الفيلم: قائمة تشغيل من data/scenes.js، شريط تقدم للفيلم كاملًا، واستئناف تلقائي */
(function(){
  var D=window.FILM_DATA, S=D.scenes;
  var $=function(id){return document.getElementById(id);};
  var vid=$('vid'), card=$('card'), fade=$('fade'), bigPlay=$('bigPlay');
  var cache={};          // نتائج فحص ملفات الفيديو
  var durations=S.map(function(s){return s.duration;});
  var idx=0, mode='none', parts=[], partI=0, localT=0, playing=false, loading=0, lastTick=0, lastSave=0;
  var hooks={};          // onSceneEnd(idx), onTime()
  var vol=1;

  function fmt(s){s=Math.max(0,Math.round(s));var m=Math.floor(s/60),r=s%60;return m+':'+(r<10?'0':'')+r;}
  function cum(i){var t=0;for(var k=0;k<i;k++)t+=durations[k];return t;}
  function total(){return durations.reduce(function(a,b){return a+b;},0);}

  /* فحص وجود ملف فيديو (يعمل أيضًا مع file://) */
  function probe(url,fallback){
    if(cache[url]!==undefined) return Promise.resolve(cache[url]);
    if(fallback && /^https?:/.test(location.protocol) && window.fetch){
      /* على الاستضافة: فحص سريع بطلب HEAD بدل تحميل الفيديو كله (مهم مع الإنترنت البطيء) */
      return fetch(url,{method:'HEAD'}).then(function(r){
        var ok=r.ok && /video|octet/i.test(r.headers.get('content-type')||'video');
        cache[url]=ok?fallback:null; return cache[url];
      }).catch(function(){ return probeVideo(url,fallback); });
    }
    return probeVideo(url,fallback);
  }
  function probeVideo(url,fallback){
    return new Promise(function(res){
      var v=document.createElement('video'), done=false;
      function fin(val){ if(done) return; done=true; cache[url]=val; v.removeAttribute('src'); v.load(); res(val); }
      v.preload='metadata'; v.muted=true;
      v.onloadedmetadata=function(){ fin(isFinite(v.duration)&&v.duration>0?v.duration:null); };
      v.onerror=function(){ fin(null); };
      setTimeout(function(){ fin(fallback||null); },60000); /* اتصال بطيء: نفترض أن الملف موجود ولا نعتبره مفقودًا */
      v.src=url;
    });
  }
  function resolve(i){
    var s=S[i];
    return probe(s.file,s.duration).then(function(d){
      if(d) return {mode:'video',parts:[{url:s.file,dur:d}]};
      return Promise.all([probe(s.partA),probe(s.partB)]).then(function(r){
        if(r[0]&&r[1]) return {mode:'video',parts:[{url:s.partA,dur:r[0]},{url:s.partB,dur:r[1]}]};
        if(r[0]) return {mode:'video',parts:[{url:s.partA,dur:r[0]}]};
        return {mode:'none',parts:[]};
      });
    });
  }
  function status(){ /* كم مقطعًا منتجًا؟ */
    var n=0, i=0, out=[];
    function step(){
      if(i>=S.length) return Promise.resolve(n);
      var batch=S.slice(i,i+7).map(function(_,k){return resolve(i+k).then(function(r){return r.mode==='video';});});
      i+=7;
      return Promise.all(batch).then(function(rs){rs.forEach(function(x){if(x)n++;}); return step();});
    }
    return step();
  }

  function setScreenInfo(){
    var s=S[idx], ch=D.chapters[s.chapterNo-1];
    $('nowChapter').textContent=ch.label+': '+ch.title;
    $('nowScene').textContent='المشهد '+s.index+': '+s.title;
    $('cardCh').textContent=ch.label+': '+ch.title; $('cardTitle').textContent=s.title;
    $('cardPlace').textContent=s.place; $('cardPoint').textContent=s.teaching;
    if(hooks.onScene) hooks.onScene(idx);
  }

  function setPlaying(p){ playing=p; $('cPlay').textContent=p?'⏸':'▶'; bigPlay.classList.toggle('hidden',p||!Player.active); if(hooks.onPlayState) hooks.onPlayState(p); }

  function load(i,offset,autoplay,opts){
    i=Math.max(0,Math.min(S.length-1,i)); idx=i; localT=0; partI=0; vid.pause();
    var my=++loading; fade.classList.add('on'); vid.poster='assets/images/scenes/'+S[i].id+'.jpg';
    setScreenInfo(); $('subs').innerHTML='';
    return resolve(i).then(function(r){
      if(my!==loading) return;
      mode=r.mode; parts=r.parts;
      if(mode==='video'){
        var d=parts.reduce(function(a,p){return a+p.dur;},0); durations[i]=d;
        card.classList.add('hidden'); vid.classList.remove('hidden');
        seekLocal(offset||0, true);
      }else{
        if(Player.skipMissing && !(opts&&opts.noSkip)){ fade.classList.remove('on'); return hooks.onSkip&&hooks.onSkip(i); }
        durations[i]=S[i].duration; vid.removeAttribute('src'); vid.classList.add('hidden'); card.classList.remove('hidden');
        localT=Math.min(offset||0,durations[i]-0.1);
      }
      drawTicks(); updateUI();
      setTimeout(function(){ fade.classList.remove('on'); },120);
      if(autoplay) play(); else setPlaying(false);
      // تحميل مسبق لفحص المشهد التالي
      if(i+1<S.length){ resolve(i+1); preloadNext(i+1); }
    });
  }
  /* تحميل مسبق للمشهد التالي لإلغاء الشاشة السوداء */
  var pre=document.createElement('video'); pre.preload='auto'; pre.muted=true; var preImg=new Image();
  function preloadNext(n){ try{ var sc=S[n]; if(!sc) return; preImg.src='assets/images/scenes/'+sc.id+'.jpg'; if(pre.getAttribute('src')!==sc.file){ pre.src=sc.file; pre.load(); } }catch(e){} }
  function seekLocal(t,quiet){
    if(mode==='video'){
      var acc=0; for(var k=0;k<parts.length;k++){ if(t<acc+parts[k].dur||k===parts.length-1){ partI=k; break;} acc+=parts[k].dur; }
      var off=Math.max(0,t-acc), url=parts[partI].url;
      var target=new URL(url,document.baseURI).href;
      if(vid.src!==target){ vid.src=url; vid.load(); }
      var go=function(){ try{vid.currentTime=Math.min(off,Math.max(0,parts[partI].dur-0.05));}catch(e){} };
      if(vid.readyState>=1) go(); else vid.addEventListener('loadedmetadata',go,{once:true});
      localT=t;
    }else{ localT=Math.max(0,Math.min(t,durations[idx]-0.1)); }
  }
  function play(){
    if(mode==='video'){ var pr=vid.play(); if(pr&&pr.catch) pr.catch(function(){ setPlaying(false); }); }
    lastTick=performance.now(); setPlaying(true); musicSync();
  }
  function pause(){ if(mode==='video') vid.pause(); setPlaying(false); musicSync(); }
  function toggle(){ playing?pause():play(); }

  vid.addEventListener('loadedmetadata',function(){ if(mode==='video'&&parts.length===1&&isFinite(vid.duration)&&vid.duration>0&&durations[idx]!==vid.duration){ durations[idx]=vid.duration; parts[0].dur=vid.duration; drawTicks(); updateUI(); } });
  vid.addEventListener('ended',function(){
    if(mode!=='video') return;
    if(partI<parts.length-1){ partI++; vid.src=parts[partI].url; vid.load(); vid.play().catch(function(){}); }
    else sceneEnd();
  });
  vid.addEventListener('error',function(){ /* ملف اختفى بعد الفحص */ if(mode==='video'&&playing){ mode='none'; durations[idx]=S[idx].duration; vid.classList.add('hidden'); card.classList.remove('hidden'); localT=0; } });
  vid.addEventListener('pause',function(){ if(mode==='video'&&playing&&!vid.ended&&document.visibilityState==='visible'&&Player.active){ /* ضغط المستخدم على أدوات المتصفح */ setPlaying(false); } });

  function sceneEnd(){
    pause();
    Progress.markWatched(S[idx].id, mode!=='video');
    if(hooks.onSceneEnd) hooks.onSceneEnd(idx);
  }

  function currentLocal(){
    if(mode==='video'){ var acc=0; for(var k=0;k<partI;k++) acc+=parts[k].dur; return acc+(vid.currentTime||0); }
    return localT;
  }
  function tick(){
    var now=performance.now(), dt=(now-lastTick)/1000; lastTick=now;
    if(!Player.active) return;
    if(playing){
      Progress.get().watchSec+=dt;
      if(mode==='none'){
        localT+=dt;
        if(localT>=durations[idx]){ localT=durations[idx]; sceneEnd(); return; }
      }else localT=currentLocal();
      if(now-lastSave>2000){ lastSave=now; Progress.position(idx,localT); }
    }
    updateUI(); subtitles();
  }
  function subtitles(){
    var s=S[idx], box=$('subs'), n=s.dialogue.length, d=durations[idx], k=Math.min(n-1,Math.floor(localT/(d/n)));
    if(!playing&&localT===0){ box.innerHTML=''; if(mode==='none') $('cardSub').textContent=''; return; }
    if(mode==='none'){ box.innerHTML=''; box.dataset.k=''; }
    var line=s.dialogue[k]; if(!line) return;
    var h='<b>'+line.speaker+':</b> '+line.text;
    if(mode!=='none' && box.dataset.k!==idx+'-'+k){ box.dataset.k=idx+'-'+k; box.innerHTML=h; }
    if(mode==='none') $('cardSub').textContent=line.speaker+': '+line.text;
  }
  function updateUI(){
    var g=cum(idx)+Math.min(localT,durations[idx]), T=total();
    $('seekFill').style.width=(100*g/T)+'%';
    $('tCur').textContent=fmt(g); $('tTot').textContent=fmt(T); $('tLeft').textContent=fmt(T-g);
    if(hooks.onTime) hooks.onTime(g,T);
  }
  function drawTicks(){
    var T=total(), box=$('ticks'), h='';
    S.forEach(function(s,i){ if(i===0) return; var c=S[i-1].chapterNo!==s.chapterNo; h+='<b class="'+(c?'ch':'')+'" style="right:'+(100*cum(i)/T)+'%"></b>'; });
    box.innerHTML=h;
  }
  function seekGlobal(frac){
    var T=total(), g=Math.max(0,Math.min(T-0.5,frac*T)), i=0;
    while(i<S.length-1 && g>=cum(i)+durations[i]) i++;
    var wasPlaying=playing; return load(i,g-cum(i),wasPlaying,{noSkip:true});
  }

  /* الموسيقى */
  var music=$('music'), musicOn=true, musicOK=false;
  music.volume=0.25; music.src='assets/audio/theme.mp3';
  music.addEventListener('canplay',function(){musicOK=true;});
  music.addEventListener('error',function(){musicOK=false;});
  function musicSync(){ if(!musicOK) return; if(playing&&musicOn&&Player.active){ music.play().catch(function(){}); } else music.pause(); }

  var Player={
    active:false, skipMissing:false,
    init:function(h){ hooks=h; lastTick=performance.now(); setInterval(tick,100);
      $('cPlay').onclick=toggle; bigPlay.onclick=toggle; vid.onclick=toggle; card.onclick=toggle;
      $('cBack').onclick=function(){ Player.seekRel(-10); };
      $('cFwd').onclick=function(){ Player.seekRel(10); };
      $('cReplay').onclick=function(){ load(idx,0,true); };
      $('cPrev').onclick=function(){ if(localT>3) load(idx,0,true); else load(idx-1,0,true); };
      $('cNext').onclick=function(){ if(idx<S.length-1) load(idx+1,0,true); };
      $('seek').addEventListener('click',function(e){ var r=this.getBoundingClientRect(); seekGlobal((r.right-e.clientX)/r.width); });
      $('cMute').onclick=function(){ vid.muted=!vid.muted; this.textContent=vid.muted?'🔇':'🔊'; };
      $('cVol').oninput=function(){ vol=+this.value; vid.volume=vol; vid.muted=false; $('cMute').textContent=vol?'🔊':'🔇'; };
      $('cMusic').onclick=function(){ musicOn=!musicOn; this.style.opacity=musicOn?1:.45; musicSync(); };
      $('cFull').onclick=function(){ var st=$('stage'); if(document.fullscreenElement) document.exitFullscreen(); else (st.requestFullscreen||st.webkitRequestFullscreen||function(){}).call(st); };
      $('skipMissing').onchange=function(){ var self=this;
        if(!self.checked){ Player.skipMissing=false; return; }
        status().then(function(n){ if(!n){ alert('لا توجد مقاطع منتجة في مجلد assets/videos بعد.'); self.checked=false; } else Player.skipMissing=true; }); };
      document.addEventListener('keydown',function(e){
        if(!Player.active||!$('qOverlay').classList.contains('hidden')) return;
        if(e.code==='Space'){ e.preventDefault(); toggle(); }
        else if(e.code==='ArrowLeft'){ Player.seekRel(10); }   // RTL: اليسار = تقدم
        else if(e.code==='ArrowRight'){ Player.seekRel(-10); }
        else if(e.key==='f'||e.key==='F'){ $('cFull').click(); }
      });
      drawTicks(); updateUI();
    },
    open:function(i,off,auto){ Player.active=true; return load(i,off,auto); },
    close:function(){ Player.active=false; pause(); Progress.position(idx,currentLocal()); },
    seekRel:function(d){ var g=cum(idx)+currentLocal()+d; seekGlobal(g/total()); },
    current:function(){return idx;}, status:status, resolve:resolve, durations:function(){return durations;},
    total:total, cum:cum, fmt:fmt, load:load, localTime:currentLocal, isPlaying:function(){return playing;}, pause:pause, play:play
  };
  window.Player=Player;
})();
