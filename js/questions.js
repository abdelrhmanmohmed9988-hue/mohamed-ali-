/* نظام الأسئلة التفاعلية والنقاط */
(function(){
  var Q=window.FILM_QUESTIONS, D=window.FILM_DATA;
  var TYPE={mcq:'اختيار من متعدد',tf:'صح أو خطأ',explain:'بم تفسر؟',consequences:'ما النتائج المترتبة على؟',compare:'قارن',infer:'استنتج من المشهد'};
  var overlay=document.getElementById('qOverlay');
  var el={type:qType,no:qNo,text:qText,choices:qChoices,fb:qFeedback,next:qNext};
  var current=null;

  function ans(id){return Progress.get().answers[id];}
  var Questions={
    all:Q,
    forScene:function(n){ for(var i=0;i<Q.length;i++) if(Q[i].afterScene===n) return Q[i]; return null; },
    isDone:function(q){var a=ans(q.id); return !!(a&&a.done);},
    show:function(q,cb){ /* cb('continue') بعد الإجابة الصحيحة، cb('retry') بعد الخاطئة */
      current=q; var st=Progress.get();
      el.type.textContent=TYPE[q.type]||''; el.no.textContent='سؤال '+(Q.indexOf(q)+1)+' من '+Q.length;
      el.text.textContent=q.text; el.choices.innerHTML=''; el.fb.className='feedback hidden'; el.next.className='btn gold hidden';
      q.choices.forEach(function(c,i){
        var b=document.createElement('button'); b.type='button'; b.className='choice'; b.textContent=c;
        b.addEventListener('click',function(){ pick(q,i,cb); });
        el.choices.appendChild(b);
      });
      overlay.classList.remove('hidden');
      var first=el.choices.querySelector('button'); if(first) first.focus();
    },
    hide:function(){overlay.classList.add('hidden');},
    maxPoints:function(){return Q.length*10;},
    chapterStats:function(chId){
      var qs=Q.filter(function(q){return q.chapter===chId;}), st=Progress.get(), first=0, done=0;
      qs.forEach(function(q){var a=st.answers[q.id]; if(a&&a.done){done++; if(a.first) first++;}});
      var pct=qs.length?first/qs.length:0, stars=done?(pct>=.8?3:(pct>=.5?2:1)):0;
      return {total:qs.length,done:done,first:first,stars:stars};
    }
  };
  function pick(q,i,cb){
    var st=Progress.get(), a=st.answers[q.id]||(st.answers[q.id]={attempts:0,first:false,done:false,chosen:[]});
    a.attempts++; a.chosen.push(i);
    var btns=el.choices.querySelectorAll('button');
    if(i===q.correct){
      a.done=true; if(a.attempts===1) a.first=true;
      var pts=a.first?10:5; st.points+=pts; Progress.save();
      btns.forEach(function(b,j){b.disabled=true; if(j===q.correct) b.classList.add('right');});
      el.fb.textContent='إجابة صحيحة. '+q.explanation+' (+'+pts+' نقاط)';
      el.fb.className='feedback'; el.next.textContent='استكمال الفيلم'; el.next.className='btn gold';
      el.next.onclick=function(){Questions.hide(); cb('continue');}; el.next.focus();
    }else{
      Progress.save();
      btns.forEach(function(b,j){b.disabled=true; if(j===i) b.classList.add('wrong');});
      el.fb.textContent='ليست هذه الإجابة. لا تُخصم نقاط. سنعيد المشهد المرتبط بالسؤال لتراجعه ثم نعيد السؤال.';
      el.fb.className='feedback'; el.next.textContent='أعد المشهد'; el.next.className='btn gold';
      el.next.onclick=function(){Questions.hide(); cb('retry');}; el.next.focus();
    }
  }
  window.Questions=Questions;
})();
