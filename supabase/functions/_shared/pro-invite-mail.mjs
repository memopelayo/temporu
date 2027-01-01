// Fixed origin, no request-origin redirects, no client-controlled destination.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeHash=/^[A-Za-z0-9_-]{30,256}$/;
import { asset, button, esc, headerBlock, icon, noteBox, tintCard, wrapEmail, FONT, MUTED } from './correo-layout.mjs';
export function inviteUrl(runtime,id,hash=null){
 if(!runtime||!['https://temporu.com','https://temporu-booking-router-test.memopelayo.workers.dev','https://temporu-pro-test.memopelayo.workers.dev'].includes(runtime.origin)||!uuid.test(id)||hash!==null&&!safeHash.test(hash))throw Error('Invalid invitation link');
 return runtime.origin+'/app/?proInvite='+encodeURIComponent(id)+(hash?'#proToken='+encodeURIComponent(hash):'');
}
export function renderProInvite(brand,url,needsPassword){
 if(typeof url!=='string'||!/^https:\/\/(temporu\.com|(?:temporu-booking-router-test|temporu-pro-test)\.memopelayo\.workers\.dev)\/app\/\?proInvite=/.test(url))throw Error('Invalid invitation URL');
 const name=String(brand||'tu negocio').replace(/[\r\n]/g,' ').slice(0,100);
 const intro=needsPassword?'Confirma tu correo y crea tu contraseña para comenzar.':'Entra con tu correo y contraseña para revisar y aceptar el acceso.';
 const base=new URL(url).origin+'/app/assets/brand';
 const subject='Tu invitación a Temporu Pro';
 const inner=headerBlock({logoSrc:asset(base,'logo-temporu-email.png'),mascotSrc:asset(base,'mascota-cafe-email.png'),mascotAlt:'Mascota de Temporu',kicker:'Invitación · Temporu Pro',title:'Tu equipo te espera.',lead:'Te invitaron a <b>'+esc(name)+'</b> en Temporu Pro. '+esc(intro),base})
 + '<tr><td class="px" style="padding:22px 28px 0;">'+tintCard(button(url,'Abrir invitación',false)+'<p style="text-align:center;margin:14px 0 0;font-family:'+FONT+';font-size:13px;color:'+MUTED+';">Entra con el correo que recibió esta invitación.</p>',true)+'</td></tr>'
 + '<tr><td class="px" style="padding:22px 28px 28px;">'+noteBox('Si no esperabas esta invitación, ignora este correo. No compartas el enlace ni tu contraseña.',icon(base,'shield',''))+'</td></tr>';
 return {subject,text:'Te invitaron a '+name+' en Temporu Pro. '+intro+'\n'+url+'\nSi no esperabas esta invitación, ignora este correo. No compartas este enlace.',html:wrapEmail({subject,preheader:'Tu equipo te espera en Temporu Pro.',inner})};
}
