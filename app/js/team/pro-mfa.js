// Explicit recent TOTP challenge for granting financial access. No token persistence.
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function action(text,fn){const b=el('button',text);b.type='button';b.className='btn outline';b.onclick=fn;return b;}
export function verifyProFinance(root,mfa){
 return new Promise((resolve,reject)=>{
  let factors=null,enrollment=null,busy=false,done=false;
  function finish(ok,error){if(done)return;done=true;enrollment=null;root.replaceChildren();ok?resolve():reject(error||Error('Verificación cancelada.'));}
  function draw(note=''){
   if(done)return;
   root.replaceChildren(el('h3','Verificación de identidad'),el('p',note||'Confirma tu identidad para autorizar importes financieros.'));
   const cancel=action('Cancelar',()=>{if(!busy)finish(false);});
   if(!factors){root.append(cancel);return;}
   if(!enrollment&&!factors.verified.length){
    if(factors.pending.length){
     for(const p of factors.pending)root.append(action('Descartar configuración incompleta',async()=>{
      if(busy||!window.confirm('¿Descartar esta configuración pendiente?'))return;
      busy=true;try{await mfa.discardPending(factors.userId,p.id);factors=await mfa.list(factors.userId);draw();}catch(e){draw(e.message);}finally{busy=false;}
     }));
    }else root.append(action('Configurar autenticador',async()=>{
     if(busy)return;busy=true;try{enrollment=await mfa.enroll(factors.userId);draw();}catch(e){draw(e.message);}finally{busy=false;}
    }));
    root.append(cancel);return;
   }
   const select=el('select');select.setAttribute('aria-label','Autenticador');
   if(enrollment){
    const key=el('input');key.readOnly=true;key.value=enrollment.secret;key.setAttribute('aria-label','Clave manual del autenticador');
    if(enrollment.qr){const image=el('img');image.src=enrollment.qr;image.alt='Código QR del autenticador';image.width=180;image.height=180;root.append(image);}
    root.append(el('p','Escanea el código o copia la clave en tu aplicación autenticadora.'),key);
   }else{
    for(const f of factors.verified){const opt=el('option',f.name);opt.value=f.id;select.append(opt);}root.append(select);
   }
   const code=el('input');code.inputMode='numeric';code.autocomplete='one-time-code';code.maxLength=6;code.setAttribute('aria-label','Código de seis dígitos');
   const verify=action('Verificar y continuar',async()=>{
    if(busy||!/^\d{6}$/.test(code.value.trim())){if(!busy)draw('Introduce un código de seis dígitos.');return;}
    busy=true;verify.disabled=true;
    try{await mfa.verify(factors.userId,enrollment?.id||select.value,code.value.trim(),!!enrollment);await mfa.assertIdentity(factors.userId);finish(true);}
    catch(e){if(!done)draw(e.message||'No se confirmó el código.');}finally{busy=false;}
   });
   root.append(code,verify,cancel);
  }
  if(!mfa){finish(false,Error('Verificación no disponible.'));return;}
  draw('Cargando autenticador…');mfa.list().then(x=>{factors=x;draw();}).catch(e=>finish(false,e));
 });
}