/* Early, isolated diagnostics. Do not collect URLs, bodies, messages, stacks,
 * account IDs, booking IDs, IP addresses or form values. */
(function () {
  'use strict';
  if (window.TemporuMonitor) return;
  var script=document.currentScript, configURL=new URL('data/config.js',script.src).href;
  var page=script.dataset?.page||'agenda';
  if(!['agenda','booking','booking_manage','signup'].includes(page))return;
  var nativeFetch=window.fetch.bind(window), target=null, config=null, ready=false, sending=false, attempts=0;
  var queue=[], recent=new Map(), storageKey='temporu:diagnostics:v1';
  var categories=['javascript','promise','asset','startup_timeout','network','server','slow_request','manual'];
  var modules=['bootstrap','agenda','absence','booking','auth','team','pro','api'];
  var agent=navigator.userAgent||'';
  var browser=/CriOS|Chrome|Chromium/.test(agent)?'chromium':/FxiOS|Firefox/.test(agent)?'firefox':/Safari/.test(agent)?'safari':'other';
  function valid(row){return row&&categories.includes(row.p_kind)&&modules.includes(row.p_module)&&['agenda','booking','booking_manage','signup'].includes(row.p_page)&&['chromium','firefox','safari','other'].includes(row.p_browser);}
  try{queue=JSON.parse(sessionStorage.getItem(storageKey)||'[]').filter(valid).slice(-12).map(function(r){return {p_page:r.p_page,p_kind:r.p_kind,p_module:r.p_module,p_browser:r.p_browser};});}catch(_){}
  function save(){try{sessionStorage.setItem(storageKey,JSON.stringify(queue.slice(-12)));}catch(_){}}
  function flush(){
    if(!ready||sending||!queue.length||!navigator.onLine)return;
    sending=true;
    var row=queue[0], controller=new AbortController(), timer=setTimeout(function(){controller.abort();},6000);
    nativeFetch(target+'/rest/v1/rpc/monitor_capture',{method:'POST',headers:{apikey:config.anonKey,'Content-Type':'application/json'},body:JSON.stringify(row),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
      .then(function(r){if(r.ok){queue.shift();save();}else if(r.status===400||r.status===404){queue.shift();save();}else throw Error('retry');})
      .then(function(){sending=false;clearTimeout(timer);if(queue.length)flush();},function(){sending=false;clearTimeout(timer);});
  }
  function record(kind,component){
    if(!categories.includes(kind)||!modules.includes(component)||attempts>=12)return;
    var key=kind+':'+component, now=Date.now();
    if(recent.has(key)&&now-recent.get(key)<60000)return;
    recent.set(key,now);attempts++;
    queue.push({p_page:page,p_kind:kind,p_module:component,p_browser:browser});queue=queue.slice(-12);save();flush();
  }
  function componentFor(path){
    var name=path.split('/').pop()||'';
    if(/^absence_/.test(name))return 'absence';
    if(/^public_|^booking_/.test(name))return 'booking';
    if(/^pro_/.test(name))return 'pro';
    if(/^team_/.test(name))return 'team';
    if(/^auth|^alta-cliente/.test(name))return 'auth';
    return 'api';
  }
  window.TemporuMonitor=Object.freeze({report:function(){record('manual',page==='agenda'?'agenda':page==='signup'?'auth':'booking');}});
  window.addEventListener('error',function(e){
    if(e.target&&e.target!==window){if(['SCRIPT','LINK'].includes(e.target.tagName))record('asset','bootstrap');}
    else record('javascript','bootstrap');
  },true);
  window.addEventListener('unhandledrejection',function(){record('promise','bootstrap');});
  window.addEventListener('online',flush);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')flush();});
  // Observe only requests to our configured backend; do not read request bodies or responses.
  // Return the original promise and leave network/business behavior unchanged.
  window.fetch=function(input,init){
    var original=nativeFetch(input,init), component=null;
    try{
      var requestURL=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
      if(target&&requestURL.origin===target&&/^\/(rest\/v1\/rpc|functions\/v1|auth\/v1)\//.test(requestURL.pathname)&&!requestURL.pathname.endsWith('/monitor_capture'))component=componentFor(requestURL.pathname);
    }catch(_){}
    if(component){
      var timer=setTimeout(function(){record('slow_request',component);},20000);
      original.then(function(r){clearTimeout(timer);if(r.status>=500)record('server',component);},function(e){clearTimeout(timer);if(e&&e.name!=='AbortError')record('network',component);});
    }
    return original;
  };
  import(configURL).then(function(m){
    var u=new URL(m.supabaseConfig.url);
    if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||!m.supabaseConfig.anonKey)return;
    config=m.supabaseConfig;target=u.origin;ready=true;flush();
  }).catch(function(){});
  // The owner shell has a deliberately empty #app until initialization.
  // A visible empty shell after 20s gets recovery UI without clearing live content.
  if(page==='agenda')setTimeout(function(){
    var app=document.querySelector('#app');
    if(!app||app.children.length||app.textContent.trim()||document.visibilityState==='hidden')return;
    record('startup_timeout','agenda');
    var notice=document.createElement('section');notice.setAttribute('role','status');notice.style.cssText='max-width:480px;margin:32px auto;padding:24px;text-align:center;';
    var title=document.createElement('h2');title.textContent='La agenda está tardando en cargar';
    var p=document.createElement('p');p.textContent='Puedes intentar cargarla nuevamente sin repetir ninguna operación.';
    var retry=document.createElement('button');retry.type='button';retry.className='btn primary';retry.textContent='Recargar agenda';retry.onclick=function(){location.reload();};
    var report=document.createElement('button');report.type='button';report.className='btn outline';report.textContent='Reportar problema';report.onclick=function(){window.TemporuMonitor.report();report.textContent='Reporte preparado';report.disabled=true;};
    notice.append(title,p,retry,report);app.append(notice);
  },20000);
  setInterval(flush,30000);
})();
