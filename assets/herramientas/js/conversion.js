'use strict';
(()=>{
 const el=id=>document.getElementById(id), panel=el('lead-panel'), form=el('conversion-form');
 if(!panel||!form)return;
 const division=document.body.dataset.label==='Salud'?'salud':'negocios',tool=document.body.dataset.tool;
 const allowedTools=new Set(['catalogo','rentabilidad','honorarios','cancelaciones','recordatorios','agenda','pagos','qr']);
 if(!allowedTools.has(tool))return;
 const config=window.TEMPORU_LEAD_CONFIG||{mode:'preview'};
 const live=config.mode==='live';
 const emit=(event,extra={})=>window.dispatchEvent(new CustomEvent('temporu:preview-metric',{detail:{version:1,mode:live?'live':'preview',event,division,tool,...extra}}));
 const open=el('lead-open'), close=el('lead-close'), submit=el('lead-send'), status=el('lead-feedback'), email=el('lead-email'), giro=el('lead-giro'),consent=el('lead-consent'),captcha=el('lead-challenge');
 let busy=false,widget=null,token='',loading=null,epoch=0;
 const retry=document.createElement('button');retry.type='button';retry.className='btn outline';retry.textContent='Reintentar verificación';retry.hidden=true;status.after(retry);
 if(captcha&&submit.parentNode===captcha.parentNode)submit.before(captcha);
 const timeout=ms=>{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);return {signal:controller.signal,clear:()=>clearTimeout(timer)};};
 const request=async(url,options,ms)=>{const timer=timeout(ms);try{return await fetch(url,{...options,signal:timer.signal});}finally{timer.clear();}};
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const setStatus=(message,error=false,canRetry=false)=>{status.textContent=message;status.dataset.state=error?'error':'status';retry.hidden=!canRetry;};
 const refresh=()=>{submit.disabled=busy||(live&&!token);};
 const resetCaptcha=()=>{token='';if(widget!==null&&window.turnstile)window.turnstile.reset(widget);refresh();};
 function loadTurnstile(){
  if(window.turnstile)return Promise.resolve();
  if(!loading)loading=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
   const fail=()=>{clearTimeout(timer);loading=null;script.remove();reject(Error('No se pudo cargar la verificación.'));};const timer=setTimeout(fail,15000);script.onload=()=>{clearTimeout(timer);resolve();};script.onerror=fail;document.head.append(script);
  });
  return loading;
 }
 async function prepare(){
  const current=++epoch;token='';refresh();setStatus('Preparando la verificación de seguridad…');
  if(!config.endpoint||!captcha){setStatus('El formulario aún no está habilitado. Puedes seguir usando las herramientas.',true);return;}
  try{
   const url=new URL(config.endpoint);
   if(url.protocol!=='https:'||!url.pathname.endsWith('/functions/v1/lead-capture')||!url.hostname.endsWith('.supabase.co'))throw Error('Configuración no válida.');
   let result;for(let attempt=0;attempt<2;attempt++){try{const r=await request(url,{method:'GET',credentials:'omit',cache:'no-store'},12000);result=await r.json();if(!r.ok||!result.ok||!result.sitekey)throw Error('Servicio no disponible');break;}catch(error){if(attempt===1)throw error;if(current!==epoch||panel.hidden)return;await delay(1000);}}
   await loadTurnstile();if(current!==epoch||panel.hidden)return;
   if(widget!==null){window.turnstile.remove(widget);widget=null;}
   widget=window.turnstile.render(captcha,{sitekey:result.sitekey,action:'lead_capture',size:'flexible',callback:value=>{token=value;refresh();if(status.textContent.startsWith('Preparando')||status.textContent.startsWith('Completa')||status.textContent.startsWith('No pudimos')||status.textContent.startsWith('La verificación'))setStatus('');},'expired-callback':()=>{token='';refresh();setStatus('La verificación caducó. Reinténtala para enviar tu solicitud.',true,true);},'error-callback':()=>{token='';refresh();setStatus('No pudimos completar la verificación. Intenta nuevamente.',true,true);}});
   if(!token)setStatus('Completa la verificación de seguridad para enviar.',false,true);
  }catch(error){if(current===epoch&&!panel.hidden)setStatus('No pudimos conectar con el formulario. Reintenta la verificación o sigue usando la herramienta sin registro.',true,true);}
 }
 function show(){panel.hidden=false;open.setAttribute('aria-expanded','true');email.focus();emit('lead_form_open');if(live)prepare();}
 function hide(){if(busy)return;epoch++;panel.hidden=true;open.setAttribute('aria-expanded','false');form.reset();setStatus('');if(live)resetCaptcha();open.focus();}
 open.addEventListener('click',()=>panel.hidden?show():hide());
 close.addEventListener('click',hide);
 retry.addEventListener('click',()=>{if(!busy&&live)prepare();});
 document.querySelectorAll('a[href^="https://temporu.com/"][href*="utm_source=temporu_herramientas"]').forEach(a=>a.addEventListener('click',()=>emit('product_cta_click',{placement:a.hasAttribute('data-product-link')?'contextual':a.closest('header')?'header':'footer'})));
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy||!form.reportValidity())return;
  if(!live){
   // Preview only: no network or persistence, not a successful request.
   emit('lead_preview_validated');form.reset();setStatus('Simulación completada. No se envió ni se guardó ningún dato.');return;
  }
  if(!token||!consent?.checked||!giro?.value)return;
  busy=true;refresh();close.disabled=true;setStatus('Enviando tu solicitud…');
  try{
   const payload={division,tool,email:email.value.trim(),profession:giro.options[giro.selectedIndex].text,consent:true,token};
   const r=await request(config.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify(payload)},25000);
   const result=await r.json();
   if(!r.ok||result.ok!==true)throw Error(result.message||'No se pudo enviar. Intenta de nuevo.');
   form.reset();setStatus('Recibimos tu solicitud. ¡Gracias por tu interés!');emit('lead_received');
  }catch(error){setStatus('No se pudo enviar. Intenta de nuevo más tarde.',true);}
  finally{busy=false;close.disabled=false;resetCaptcha();}
 });
 refresh();
 const actionIds={rentabilidad:['pdf','copy'],honorarios:['pdf','copy'],cancelaciones:['pdf','copy'],agenda:['ag-pdf'],recordatorios:['msg-copy','msg-wa'],qr:['qr-png','qr-svg']};
 for(const id of (actionIds[tool]||[])){
  const b=el(id);if(b)b.addEventListener('click',()=>{if(!b.disabled)emit('tool_action_intent',{action:id});});
 }
 if(tool==='pagos')document.querySelectorAll('a[download]').forEach(a=>a.addEventListener('click',()=>emit('tool_action_intent',{action:'xlsx'})));
 emit('tool_page_view');
})();
