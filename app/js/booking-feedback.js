import {digits} from './util.js?v=4eeeb7f0e3';
export function contactErrors(name,phone,email,{optional=false,emailOptional=optional,existingPhone=false,existingName=false}={}){
 const n=String(name||'').trim(),p=String(phone||'').trim(),e=String(email||'').trim(),count=digits(p).length;
 return {
  name: (!optional&&!existingName&&!n)||n.length>80 ? 'Escribe un nombre válido.' : '',
  phone: (p||(!optional&&!existingPhone))&&count!==10 ? count<10?'Faltan '+(10-count)+' dígitos.':'El WhatsApp debe tener 10 dígitos.' : '',
  email: (e||!emailOptional)&&(e.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))?'Ingresa un correo electrónico válido.':''
 };
}
export function fieldFeedback(input,message,show=false){
 if(!input)return;
 const wrap=input.closest?.('.inp'),field=input.closest?.('.f');
 if(!field)return;
 if(show)input.dataset.touched='1';
 const invalid=!!message&&(input.dataset.touched==='1'||!!input.value.trim());
 wrap?.classList.toggle('is-invalid',invalid);
 input.setAttribute('aria-invalid',String(invalid));
 let label=field.querySelector('.booking-field-error');
 if(!label){label=document.createElement('p');label.className='err booking-field-error';label.id=input.id+'-feedback';field.append(label);input.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),label.id].filter(Boolean).join(' '));}
 label.hidden=!invalid;label.textContent=invalid?message:'';
}
export function pendingButton(button,label){
 if(!button)return ()=>{};
 const html=button.innerHTML,wasDisabled=button.disabled;button.disabled=true;button.classList.add('is-pending');button.setAttribute('aria-busy','true');button.textContent=label;
 return ()=>{if(button.isConnected){button.innerHTML=html;button.disabled=wasDisabled;button.classList.remove('is-pending');button.removeAttribute('aria-busy');}};
}
export function mailStatus(result){
 return result?.sent?'Confirmación enviada por correo.':result?.reason==='not_configured'||result?.reason==='qa_delivery_disabled'?'Correo no enviado: servicio de envío no disponible.':result?.reason==='no_email'?'No se registró correo.':'No se pudo confirmar el envío de correo.';
}

export function runButtonAction(button,fn,event,label='Procesando…'){
 if(button.disabled)return;
 const result=fn(event);
 if(!result||typeof result.then!=='function')return result;
 const finish=pendingButton(button,label);
 return Promise.resolve(result).finally(finish);
}
