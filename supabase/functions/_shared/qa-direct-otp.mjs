// QA-only transport. No production configuration or Auth templates are changed.
export const QA_PRO_ORIGIN = 'https://temporu-pro-test.memopelayo.workers.dev';
export function usesDirectQaOtp(runtime) {
  return runtime?.kind === 'qa' && runtime.origin === QA_PRO_ORIGIN;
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
    const sent=await fetchImpl('https://api.brevo.com/v3/smtp/email',{
      method:'POST',
      headers:{'api-key':env.apiKey,'Content-Type':'application/json','Accept':'application/json'},
      signal:AbortSignal.timeout(12000),
      body:JSON.stringify({
        sender:{email:env.senderEmail,name:env.senderName||'Temporu'},
        to:[{email}],subject:'[Temporu-Test QA] Tu código de verificación',
        textContent:'Tu código de verificación de Temporu-Test es: '+code+'. Prueba autorizada. No compartas el código con terceros.',
        htmlContent:'<html lang="es-MX"><body><p>Tu código de verificación de Temporu-Test es:</p><p style="font-size:30px;font-weight:600">'+code+'</p><p>Prueba autorizada. No compartas el código con terceros.</p></body></html>',
        tags:['temporu-pro-qa-otp'],
      }),
    });
    return sent.ok ? {ok:true}: {ok:false,reason:'delivery'};
  }catch {return {ok:false,reason:'delivery'};}
}
