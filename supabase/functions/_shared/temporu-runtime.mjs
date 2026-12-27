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
export function signupConfirmRedirect(runtime) {
  if (!runtime) throw new Error('Unknown Temporu project');
  return runtime.origin + '/alta/confirmacion.html';
}
export function signupResendArgs(runtime, email) {
  if (!runtime) throw new Error('Unknown Temporu project');
  return {type:'signup', email, options:{emailRedirectTo:signupConfirmRedirect(runtime)}};
}
export function deliveryFlag(runtime, flag) {
  return !!runtime?.deliveryEnabled && flag === 'true';
}

export function parseEmailAllowlist(raw) {
  return String(raw || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0 && item.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item));
}

export function recipientAllowlisted(email, rawAllowlist) {
  const needle = String(email || '').trim().toLowerCase();
  if (!needle) return false;
  return parseEmailAllowlist(rawAllowlist).includes(needle);
}

// QA keeps deliveryEnabled false. Allowlisted test recipients may still receive
// alta-resumen / cita-confirmacion when the enable flag and provider secrets are set.
export function deliveryAllowed(runtime, flag, email, rawAllowlist) {
  if (!runtime || flag !== 'true') return false;
  if (runtime.kind === 'production') return runtime.deliveryEnabled === true;
  if (runtime.kind === 'qa') return recipientAllowlisted(email, rawAllowlist);
  return false;
}

export function recoveryRedirectTo(runtime) {
  if (!runtime) throw new Error('Unknown Temporu project');
  return runtime.origin + '/alta/recuperar.html';
}

// Only an explicitly configured, fixed Pro QA hostname can select the Pro origin.
// Production ignores all request origin and QA settings; unknown origins cannot become redirects.
const PRO_QA_ORIGIN = 'https://temporu-pro-test.memopelayo.workers.dev';
export function requestRuntime(supabaseUrl, requestOrigin, configuredProOrigin) {
  const runtime=temporuRuntime(supabaseUrl);
  if (runtime?.kind !== 'qa' || requestOrigin !== PRO_QA_ORIGIN) return runtime;
  if (configuredProOrigin !== PRO_QA_ORIGIN) return null;
  return {...runtime, origin: PRO_QA_ORIGIN, cleanLinks:true};
}
export function inviteRuntime(supabaseUrl, configuredProOrigin) {
  const runtime=temporuRuntime(supabaseUrl);
  if (runtime?.kind !== 'qa') return runtime;
  return requestRuntime(supabaseUrl,PRO_QA_ORIGIN,configuredProOrigin);
}


/** Auth mail is intentionally enabled in production; QA must explicitly allow each recipient. */
export function authMailRecipientAllowed(runtime, email, rawAllowlist) {
  if (runtime?.kind === 'production') return runtime.deliveryEnabled === true;
  if (runtime?.kind === 'qa') return recipientAllowlisted(email, rawAllowlist);
  return false;
}

// Additive test recipients; existing list remains untouched. Production ignores QA lists.
export function combinedQaAllowlist(primary, extra) {
  return [...new Set([...parseEmailAllowlist(primary), ...parseEmailAllowlist(extra)])].join(',');
}
