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
  var os=/iPhone|iPad|iPod/.test(agent)?'ios':/Android/.test(agent)?'android':/Windows/.test(agent)?'windows':/Mac OS/.test(agent)?'macos':/Linux/.test(agent)?'linux':'other';
  var classes=['TypeError','ReferenceError','SyntaxError','RangeError','Error','Other'];
  var browser=/CriOS|Chrome|Chromium/.test(agent)?'chromium':/FxiOS|Firefox/.test(agent)?'firefox':/Safari/.test(agent)?'safari':'other';
  function valid(row){return row&&categories.includes(row.p_kind)&&modules.includes(row.p_module)&&['agenda','booking','booking_manage','signup'].includes(row.p_page)&&['chromium','firefox','safari','other'].includes(row.p_browser);}
  try{queue=JSON.parse(sessionStorage.getItem(storageKey)||'[]').filter(valid).slice(-12).map(function(r){return {p_page:r.p_page,p_kind:r.p_kind,p_module:r.p_module,p_browser:r.p_browser,meta:r.meta&&typeof r.meta==='object'?{status:Number.isInteger(r.meta.status)&&r.meta.status>=500&&r.meta.status<=599?r.meta.status:null,error_class:classes.includes(r.meta.error_class)?r.meta.error_class:null,os:['ios','android','windows','macos','linux','other'].includes(r.meta.os)?r.meta.os:null,release:/^[a-f0-9]{40}$/.test(r.meta.release||'')?r.meta.release:null}:null};});}catch(_){}
  function save(){try{sessionStorage.setItem(storageKey,JSON.stringify(queue.slice(-12)));}catch(_){}}
  function flush(){
    if(!ready||sending||!queue.length||!navigator.onLine)return;
    sending=true;
    var row=queue[0], controller=new AbortController(), timer=setTimeout(function(){controller.abort();},6000);
    var v2=!!config.monitorRelease;
    var payload={p_page:row.p_page,p_kind:row.p_kind,p_module:row.p_module,p_browser:row.p_browser};
    if(v2)Object.assign(payload,{p_status:row.meta?.status??null,p_error_class:row.meta?.error_class??null,p_os:row.meta?.os??null,p_release:row.meta?.release??null});
    nativeFetch(target+'/rest/v1/rpc/monitor_capture'+(v2?'_v2':''),{method:'POST',headers:{apikey:config.anonKey,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
      .then(function(r){if(r.ok){queue.shift();save();}else if(r.status===400||r.status===404){queue.shift();save();}else throw Error('retry');})
      .then(function(){sending=false;clearTimeout(timer);if(queue.length)flush();},function(){sending=false;clearTimeout(timer);});
  }
  function record(kind,component,details={}){
    if(!categories.includes(kind)||!modules.includes(component)||attempts>=12)return;
    var key=kind+':'+component, now=Date.now();
    if(recent.has(key)&&now-recent.get(key)<60000)return;
    recent.set(key,now);attempts++;
    queue.push({p_page:page,p_kind:kind,p_module:component,p_browser:browser,meta:{status:details.status??null,error_class:classes.includes(details.error_class)?details.error_class:null,os:os,release:config?.monitorRelease??null}});queue=queue.slice(-12);save();flush();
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
  var reportDialog=null;
  var reasons=[['loading','Pantalla que no carga'],['booking','Problema con una cita'],['absence','Gestión de ausencias'],['notification','Notificaciones o correo'],['account','Acceso a mi cuenta'],['other','Otro problema']];
  function defaultModule(){return page==='agenda'?'agenda':page==='signup'?'auth':'booking';}
  function sensitiveDescription(value){return /@|https?:\/\/|www\.|(?:[0-9][ .()+-]*){7,}|[A-Za-z0-9_-]{24,}|(?:contraseña|password|token|api[ _-]?key)\s*[:=]/i.test(value);}
  function reportModule(reason,context){
    return reason==='absence'?'absence':reason==='booking'?'booking':reason==='account'?'auth':(modules.includes(context)?context:defaultModule());
  }
  function openReport(context){
    if(reportDialog&&reportDialog.isConnected){reportDialog.querySelector('select')?.focus();return;}
    var opener=document.activeElement;
    var dialog=document.createElement('dialog');reportDialog=dialog;
    dialog.className='temporu-report-dialog';dialog.setAttribute('aria-labelledby','temporu-report-title');
    dialog.innerHTML='<style>.temporu-report-dialog{position:fixed;inset:auto 0 0;margin:auto;width:min(100%,500px);max-width:100%;max-height:90dvh;overflow:auto;border:0;border-radius:24px 24px 0 0;padding:24px 20px max(24px,env(safe-area-inset-bottom));background:#f9f9f7;color:#20372b;box-shadow:0 -8px 48px #0003;z-index:2147483646;box-sizing:border-box;font:inherit}.temporu-report-dialog::backdrop{background:#15251e80}.temporu-report-dialog h2{font-size:24px;margin:0 0 10px;letter-spacing:-.03em}.temporu-report-dialog p{line-height:1.45;margin:0 0 14px}.temporu-report-dialog label{font-weight:600;display:block;margin:18px 0 6px}.temporu-report-dialog select,.temporu-report-dialog textarea{font:inherit;width:100%;border:1px solid #ccd5cf;border-radius:12px;background:#fff;padding:12px;box-sizing:border-box;color:inherit}.temporu-report-dialog textarea{resize:vertical;min-height:96px}.temporu-report-dialog .report-foot{display:grid;gap:10px;margin-top:20px}.temporu-report-dialog button{width:100%;min-height:44px}.temporu-report-dialog [role=status]{margin-top:12px;color:#9c4f35}.temporu-report-dialog small{display:block;color:#52675a;margin-top:6px;line-height:1.4}@media(min-width:600px){.temporu-report-dialog{inset:0;border-radius:24px}}</style><form><h2 id="temporu-report-title">Reportar un problema</h2><p>Cuéntanos qué sucedió. El reporte llegará al equipo de Temporu.</p><label for="temporu-report-reason">Tipo de problema</label><select id="temporu-report-reason" required><option value="">Selecciona un motivo</option></select><label for="temporu-report-detail">Describe lo sucedido (opcional)</label><textarea id="temporu-report-detail" maxlength="300" placeholder="¿Qué estabas intentando hacer?"></textarea><small>No incluyas nombres, teléfonos, correos, contraseñas ni datos de clientes. Adjuntaremos únicamente el módulo, la pantalla y el tipo de navegador.</small><div role="status" aria-live="polite"></div><div class="report-foot"><button class="btn primary" type="submit">Enviar reporte</button><button class="btn outline" type="button" data-report-close>Cancelar</button></div></form>';
    var form=dialog.querySelector('form'), select=dialog.querySelector('select'), detail=dialog.querySelector('textarea'), status=dialog.querySelector('[role=status]'), send=dialog.querySelector('[type=submit]'), close=dialog.querySelector('[data-report-close]');
    reasons.forEach(function(r){var option=document.createElement('option');option.value=r[0];option.textContent=r[1];select.append(option);});
    var id=crypto.randomUUID(),busy=false;
    function dismiss(){if(busy)return;if(typeof dialog.close==='function'&&dialog.open)dialog.close();dialog.remove();reportDialog=null;if(opener?.isConnected)opener.focus();}
    close.onclick=dismiss;
    dialog.addEventListener('cancel',function(e){e.preventDefault();dismiss();});
    form.addEventListener('submit',async function(e){
      e.preventDefault();if(busy||!select.value)return;
      var text=detail.value.trim();
      if(sensitiveDescription(text)){status.textContent='Quita correos, teléfonos, enlaces, identificadores o contraseñas del texto.';return;}
      if(!ready||!navigator.onLine){status.textContent='Todavía no hay conexión. Conserva esta pantalla e inténtalo de nuevo.';return;}
      busy=true;send.disabled=true;close.disabled=true;select.disabled=true;detail.disabled=true;status.textContent='Enviando reporte…';
      var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},10000);
      try{
        var response=await nativeFetch(target+'/rest/v1/rpc/monitor_submit_report',{method:'POST',headers:{apikey:config.anonKey,'Content-Type':'application/json'},body:JSON.stringify({p_id:id,p_page:page,p_module:reportModule(select.value,context),p_browser:browser,p_reason:select.value,p_description:text||null}),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok||await response.json()!==true)throw Error('not accepted');
        form.replaceChildren();var title=document.createElement('h2');title.id='temporu-report-title';title.textContent='Reporte recibido';var msg=document.createElement('p');msg.textContent='Gracias. El equipo de Temporu podrá revisar lo sucedido.';var done=document.createElement('button');done.type='button';done.className='btn primary';done.textContent='Cerrar';done.onclick=dismiss;form.append(title,msg,done);done.focus();
      }catch(_){status.textContent='No pudimos confirmar el envío. Puedes reintentar sin duplicar el reporte.';send.disabled=false;close.disabled=false;select.disabled=false;detail.disabled=false;}
      finally{clearTimeout(timer);busy=false;}
    });
    document.body.append(dialog);
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    select.focus();
  }
  function addReportControl(container,context){
    if(!container||container.querySelector('[data-report-problem]'))return;
    var button=document.createElement('button');button.type='button';button.className='btn outline sm';button.textContent='Reportar un problema';button.dataset.reportProblem=context||defaultModule();container.append(button);
  }
  document.addEventListener('click',function(e){
    var button=e.target.closest?.('[data-report-problem]');if(!button)return;e.preventDefault();e.stopPropagation();openReport(button.dataset.reportProblem);
  },true);
  // Error screens that appear without the usual app navigation. Do not attach
  // controls to individual field validation messages.
  function recoverReportControls(){
    document.querySelectorAll('#app .h1').forEach(function(h){if(['No se conectó','No encontramos esa página'].includes(h.textContent.trim()))addReportControl(h.parentElement,defaultModule());});
    document.querySelectorAll('.abs-error').forEach(function(error){addReportControl(error.parentElement,'absence');});
  }
  if(typeof MutationObserver!=='undefined'){
    var observer=new MutationObserver(recoverReportControls);
    observer.observe(document.body,{childList:true,subtree:true});recoverReportControls();
  }
  window.TemporuMonitor=Object.freeze({report:openReport,open:openReport});
  window.addEventListener('error',function(e){
    if(e.target&&e.target!==window){if(['SCRIPT','LINK'].includes(e.target.tagName))record('asset','bootstrap');}
    else record('javascript','bootstrap',{error_class:classes.includes(e.error?.name)?e.error.name:'Other'});
  },true);
  window.addEventListener('unhandledrejection',function(e){record('promise','bootstrap',{error_class:classes.includes(e?.reason?.name)?e.reason.name:'Other'});});
  window.addEventListener('online',flush);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')flush();});
  // Observe only requests to our configured backend; do not read request bodies or responses.
  // Return the original promise and leave network/business behavior unchanged.
  window.fetch=function(input,init){
    var original=nativeFetch(input,init), component=null;
    try{
      var requestURL=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
      if(target&&requestURL.origin===target&&/^\/(rest\/v1\/rpc|functions\/v1|auth\/v1)\//.test(requestURL.pathname)&&! /\/monitor_(capture|capture_v2|submit_report)$/.test(requestURL.pathname))component=componentFor(requestURL.pathname);
    }catch(_){}
    if(component){
      var timer=setTimeout(function(){record('slow_request',component);},20000);
      original.then(function(r){clearTimeout(timer);if(r.status>=500)record('server',component,{status:r.status});},function(e){clearTimeout(timer);if(e&&e.name!=='AbortError')record('network',component);});
    }
    return original;
  };
  import(configURL).then(function(m){
    var u=new URL(m.supabaseConfig.url);
    if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||!m.supabaseConfig.anonKey)return;
    config=m.supabaseConfig;target=u.origin;ready=true;flush();
  }).catch(function(){});
  // The owner shell shows a startup placeholder until initialization.
  // A visible empty shell after 20s gets recovery UI without clearing live content.
  if(page==='agenda')setTimeout(function(){
    var app=document.querySelector('#app');
    if(!app||document.visibilityState==='hidden')return;
    var boot=app.querySelector(':scope > [data-agenda-startup]');
    if(!boot&&(app.children.length||app.textContent.trim()))return;
    record('startup_timeout','agenda');
    var notice=document.createElement('section');notice.setAttribute('role','status');notice.style.cssText='max-width:480px;margin:32px auto;padding:24px;text-align:center;';
    var title=document.createElement('h2');title.textContent='La agenda está tardando en cargar';
    var p=document.createElement('p');p.textContent='Puedes intentar cargarla nuevamente sin repetir ninguna operación.';
    var retry=document.createElement('button');retry.type='button';retry.className='btn primary';retry.textContent='Recargar agenda';retry.onclick=function(){location.reload();};
    var report=document.createElement('button');report.type='button';report.className='btn outline';report.textContent='Reportar problema';report.dataset.reportProblem='agenda';
    notice.append(title,p,retry,report);if(boot)boot.replaceWith(notice);else app.append(notice);
  },20000);
  setInterval(flush,30000);
})();
