/* عامل خدمة: يحفظ ملفات الفيلم بعد أول تحميل ليعمل بدون إنترنت */
var CACHE='film-v3';
self.addEventListener('install',function(e){ self.skipWaiting(); });
self.addEventListener('activate',function(e){ e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==CACHE;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();})); });
function rangeResp(resp,req){
  var h=req.headers.get('range'); if(!h) return resp;
  var m=/bytes=(\d*)-(\d*)/.exec(h); if(!m) return resp;
  return resp.arrayBuffer().then(function(buf){
    var size=buf.byteLength, start=m[1]?+m[1]:0, end=m[2]?Math.min(+m[2],size-1):size-1;
    if(!m[1]&&m[2]){ start=Math.max(0,size-(+m[2])); end=size-1; }
    return new Response(buf.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{'Content-Type':resp.headers.get('Content-Type')||'video/mp4','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size,'Accept-Ranges':'bytes'}});
  });
}
self.addEventListener('fetch',function(e){
  var req=e.request; if(req.method!=='GET'&&req.method!=='HEAD') return;
  var url=new URL(req.url); if(url.origin!==location.origin) return;
  e.respondWith(caches.open(CACHE).then(function(c){
    return c.match(req.url,{ignoreSearch:true}).then(function(hit){
      if(hit) return req.method==='HEAD'?new Response(null,{status:200,headers:hit.headers}):rangeResp(hit.clone(),req);
      var plain=new Request(req.url,{cache:'no-cache'});
      return fetch(plain).then(function(r){
        if(r.ok&&r.status===200){ c.put(req.url,r.clone()); return req.method==='HEAD'?new Response(null,{status:200,headers:r.headers}):rangeResp(r,req); }
        return r;
      });
    });
  }).catch(function(){ return fetch(req); }));
});
self.addEventListener('message',function(e){
  var d=e.data||{}; if(d.type!=='precache') return;
  var urls=d.urls||[], port=e.ports[0], done=0, fail=0;
  e.waitUntil(caches.open(CACHE).then(function(c){
    var i=0;
    function worker(){
      if(i>=urls.length) return Promise.resolve();
      var u=urls[i++];
      return c.match(u,{ignoreSearch:true}).then(function(h){
        if(h) return;
        return fetch(new Request(u,{cache:'no-cache'})).then(function(r){ if(r.ok) return c.put(u,r); fail++; }).catch(function(){ fail++; });
      }).then(function(){ done++; if(port) port.postMessage({done:done,total:urls.length,fail:fail}); return worker(); });
    }
    return Promise.all([worker(),worker(),worker()]);
  }).then(function(){ if(port) port.postMessage({finished:true,done:done,total:urls.length,fail:fail}); }));
});
