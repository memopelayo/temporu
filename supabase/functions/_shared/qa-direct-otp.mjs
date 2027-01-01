import { asset, headerBlock, noteBox, icon, tintCard, wrapEmail } from './correo-layout.mjs';
// QA-only transport. No production configuration or Auth templates are changed.
export const QA_PRO_ORIGIN = 'https://temporu-pro-test.memopelayo.workers.dev';
export function usesDirectQaOtp(runtime) {
  return runtime?.kind === 'qa' && runtime.origin === QA_PRO_ORIGIN;
}
export function renderQaOtp(code){
  if(!/^\d{6}$/.test(code||''))throw new Error('Invalid verification code');
  const base=QA_PRO_ORIGIN+'/app/assets/brand';
  const subject='[Temporu-Test QA] Tu código de verificación';
  const inner=headerBlock({logoSrc:asset(base,'logo-temporu-email.png'),mascotSrc:asset(base,'mascota-avisos-email.png'),mascotAlt:'Mascota de Temporu',kicker:'Bienvenida · Pruebas QA',title:'Tu código de verificación',lead:'Tu cuenta de Temporu está casi lista. Utiliza este código de seis dígitos para el alta que solicitaste.',base})
    +'<tr><td class="px" style="padding:22px 28px 0;">'+tintCard('<p style="margin:0;text-align:center;color:#1B4332;font-family:Arial,sans-serif;font-size:32px;font-weight:700;letter-spacing:5px;">'+code+'</p>',true)+'</td></tr>'
    +'<tr><td class="px" style="padding:22px 28px 28px;">'+noteBox('Prueba autorizada. Compártelo únicamente con el personal autorizado que está configurando tu cuenta. Si no solicitaste esta alta, ignora el mensaje. No compartas tu contraseña.',icon(base,'shield',''))+'</td></tr>';
  return {subject,text:'Tu código de verificación de Temporu-Test es: '+code+'. Prueba autorizada. Compártelo únicamente con el personal autorizado que configura el alta que solicitaste. No compartas tu contraseña.',html:wrapEmail({subject,preheader:'Código de verificación para un alta autorizada en QA.',inner})};
}
export async function sendDirectQaOtp({admin, runtime, email, userId, masterId, env, fetchImpl = fetch, now = Date.now}) {
  if (!usesDirectQaOtp(runtime) || !env.apiKey || !env.senderEmail) return {ok:false, reason:'configuration'};
  // Existing account ownership and unconfirmed status must be known before
  // generateLink, which may otherwise create a user for an unknown address.
  const checked=await admin.auth.admin.getUserById(userId);
  const user=checked.data?.user;
  if(checked.error || !user || user.id!==userId || user.email?.toLowerCase()!==email || user.email_confirmed_at || user.app_metadata?.temporu_password_pending!==true) return {ok:false, reason:'account'};
  // Atomic cooldown on the private alta row; a failed send also consumes it.
  const time=now();
  const next=new Date(time+120000).toISOString();
  const claimed=await admin.from('alta_clientes').update({otp_send_after:next})
    .eq('user_id',userId).eq('master_id',masterId).eq('email',email).is('confirmed_at',null)
    .or('otp_send_after.is.null,otp_send_after.lte.'+new Date(time).toISOString()).select('user_id').maybeSingle();
  if(claimed.error) return {ok:false,reason:'claim'};
  if(!claimed.data) return {ok:false,reason:'rate_limit'};
  // The current signup path creates the pending Auth identity first. Use the
  // official admin magiclink generator only for that exact existing identity;
  // verifyOtp(type:email) consumes the generated OTP, not the URL.
  const generated=await admin.auth.admin.generateLink({type:'magiclink',email,options:{redirectTo:QA_PRO_ORIGIN+'/alta/confirmacion.html'}});
  const actual=generated.data?.user;
  const code=generated.data?.properties?.email_otp;
  if(generated.error || actual?.id!==userId || actual?.email_confirmed_at || actual?.app_metadata?.temporu_password_pending!==true || !/^\d{6}$/.test(code||'')) return {ok:false,reason:'generate'};
  try{
    const mail=renderQaOtp(code);
    const sent=await fetchImpl('https://api.brevo.com/v3/smtp/email',{
      method:'POST',
      headers:{'api-key':env.apiKey,'Content-Type':'application/json','Accept':'application/json'},
      signal:AbortSignal.timeout(12000),
      body:JSON.stringify({
        sender:{email:env.senderEmail,name:env.senderName||'Temporu'},
        to:[{email}],subject:mail.subject,
        textContent:mail.text,
        htmlContent:mail.html,
        tags:['temporu-pro-qa-otp'],
      }),
    });
    return sent.ok ? {ok:true}: {ok:false,reason:'delivery'};
  }catch {return {ok:false,reason:'delivery'};}
}
