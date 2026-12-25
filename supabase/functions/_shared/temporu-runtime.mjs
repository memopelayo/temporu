// Runtime identity comes only from the server's Supabase URL, never request data.
const QA = Object.freeze({
  kind:'qa',
  origin:'https://temporu-booking-router-test.memopelayo.workers.dev',
  deliveryEnabled:false,
  cleanLinks:false,
});
const PROD = Object.freeze({
  kind:'production',
  origin:'https://temporu.com',
  deliveryEnabled:true,
  cleanLinks:true,
});
export function temporuRuntime(supabaseUrl) {
  const value = String(supabaseUrl || '').replace(/\/$/,'');
  if (value === 'https://rtvtfhdwfemyjfqjpnrm.supabase.co') return QA;
  if (value === 'https://akykvhposjgtfuferewp.supabase.co') return PROD;
  return null; // Unknown project must never send or create customer accounts.
}
export function bookingUrl(runtime, slug, requestedClean) {
  return runtime.origin + (runtime.cleanLinks && requestedClean === true
    ? '/negocios/' : '/reservar.html?n=') + encodeURIComponent(slug || '');
}
export function signupResendArgs(runtime, email) {
  if (!runtime) throw new Error('Unknown Temporu project');
  // Preserve the production template/default redirect until explicitly activated.
  return runtime.kind === 'qa'
    ? {type:'signup', email, options:{emailRedirectTo:runtime.origin+'/alta/confirmacion.html'}}
    : {type:'signup', email};
}
export function deliveryFlag(runtime, flag) {
  return !!runtime?.deliveryEnabled && flag === 'true';
}
