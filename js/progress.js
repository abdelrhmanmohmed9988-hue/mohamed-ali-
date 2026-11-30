/* حفظ التقدم في LocalStorage (مع بديل في الذاكرة إن كان التخزين غير متاح) */
(function(){
  var KEY='maf-progress-v1', mem=null;
  function fresh(){return {v:1,scene:0,t:0,started:false,finished:false,watched:{},preview:{},answers:{},points:0,name:'',watchSec:0,medals:[],totalSeen:0};}
  function load(){
    try{var raw=localStorage.getItem(KEY); if(raw){var o=JSON.parse(raw); if(o&&o.v===1) return o;}}catch(e){ if(mem) return mem; }
    return mem||fresh();
  }
  var state=load();
  var Progress={
    get:function(){return state;},
    save:function(){ mem=state; try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){} },
    reset:function(keepName){var n=state.name; state=fresh(); if(keepName) state.name=n; Progress.save();},
    markWatched:function(id,isPreview){ state.watched[id]=true; if(isPreview) state.preview[id]=true; else delete state.preview[id]; Progress.save(); },
    position:function(scene,t){ state.scene=scene; state.t=Math.max(0,t||0); state.started=true; Progress.save(); },
    hasStarted:function(){return state.started;}
  };
  window.Progress=Progress;
})();
