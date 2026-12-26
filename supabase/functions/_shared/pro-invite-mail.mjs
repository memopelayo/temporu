// Fixed origin, no request-origin redirects, no client-controlled destination.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeHash=/^[A-Za-z0-9_-]{30,256}$/;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function inviteUrl(runtime,id,hash=null){
 if(!runtime||!['https://temporu.com','https://temporu-booking-router-test.memopelayo.workers.dev','https://temporu-pro-test.memopelayo.workers.dev'].includes(runtime.origin)||!uuid.test(id)||hash!==null&&!safeHash.test(hash))throw Error('Invalid invitation link');
 return runtime.origin+'/app/?proInvite='+encodeURIComponent(id)+(hash?'#proToken='+encodeURIComponent(hash):'');
}
export function renderProInvite(brand,url,needsPassword){
 if(typeof url!=='string'||!/^https:\/\/(temporu\.com|(?:temporu-booking-router-test|temporu-pro-test)\.memopelayo\.workers\.dev)\/app\/\?proInvite=/.test(url))throw Error('Invalid invitation URL');
 const name=String(brand||'tu negocio').replace(/[\r\n]/g,' ').slice(0,100);
 const intro=needsPassword?'Confirma tu correo y crea tu contraseña para comenzar.':'Entra con tu correo y contraseña para revisar y aceptar el acceso.';
 return {subject:'Tu invitación a Temporu Pro',text:'Te invitaron a '+name+' en Temporu Pro. '+intro+'\n'+url+'\nSi no esperabas esta invitación, ignora este correo.',html:'<!doctype html><html lang="es"><body style="margin:0;background:#f5f3ec;padding:24px;font-family:Arial,sans-serif;color:#203b30"><div style="max-width:540px;margin:auto;background:white;border-radius:20px;padding:28px"><p style="font-weight:bold;letter-spacing:.04em;color:#315643">temporu</p><h1 style="font-size:28px">Tu equipo te espera.</h1><p>Te invitaron a <b>'+esc(name)+'</b> en Temporu Pro.</p><p>'+esc(intro)+'</p><p style="margin:30px 0"><a style="display:inline-block;background:#204334;color:white;padding:15px 22px;border-radius:28px;text-decoration:none" href="'+esc(url)+'">Abrir invitación</a></p><p style="font-size:14px;color:#66736e">Si no esperabas esta invitación, ignora este correo. No compartas este enlace.</p></div></body></html>'};
}