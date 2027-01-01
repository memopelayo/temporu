import { createData } from '../../js/data/index.js?v=20270101login';

const params = new URLSearchParams(location.search);
const allowedPaths = new Set(['/app/','/app','/app/index.html','/alta/','/alta','/alta/index.html','/app/admin/','/app/admin','/app/admin/index.html']);
function returnPath(value) {
  try {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/app/';
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin || !allowedPaths.has(url.pathname)) return '/app/';
    return url.pathname + url.search;
  } catch { return '/app/'; }
}
const destination = returnPath(params.get('return'));
const isGeneric = /^\/app(?:\/index\.html|\/)?$/.test(destination.split('?')[0]) && !/[?&](?:n|pro|team|invite)=/.test(destination);
const isMasterEntry = /^\/(?:alta|app\/admin)(?:\/|$)/.test(destination);
const brand = params.get('brand') === 'salud' ? 'salud' : 'negocios';
const ui = window.TemporuLoginUI;
const mascot = window.TemporuMascot;
const form = document.getElementById('login-form');
const email = document.getElementById('login-email');
const password = document.getElementById('login-pass');
const button = document.getElementById('btn-submit');
const passError = document.getElementById('pass-err-text');
const emailError = document.getElementById('email-err-text');
let busy = false;
let data;

function view(state) { document.body.dataset.view = state; }
function error(field, message) {
  const input = field === 'email' ? email : password;
  const label = field === 'email' ? emailError : passError;
  document.getElementById(field === 'email' ? 'field-email' : 'field-pass').classList.add('has-error');
  input.setAttribute('aria-invalid', 'true');
  label.textContent = message;
  view('error');
  mascot?.set('error');
}
function clearErrors() {
  for (const [field, input] of [['field-email',email],['field-pass',password]]) {
    document.getElementById(field).classList.remove('has-error');
    input.removeAttribute('aria-invalid');
  }
}
function setBusy(on) {
  busy = on;
  button.disabled = on;
  button.classList.toggle('is-loading', on);
  button.setAttribute('aria-busy', String(on));
  view(on ? 'loading' : 'first');
}
async function verifyMaster() {
  try { return (await data.isMaster())?.ok === true; }
  catch { return false; }
}
function success(authorizedMaster) {
  if (authorizedMaster) ui.transformTo('master', {at:'post-password', pose:'exito', instant:true});
  view('success');
  document.getElementById('banner-success').classList.add('is-visible');
  password.value = '';
  mascot?.celebrate();
  // Real navigation is not gated by animation duration. The admin boot independently verifies its RPC.
  if (authorizedMaster && (isGeneric || brand === 'salud' || isMasterEntry)) {
    location.replace(isMasterEntry ? destination : '/alta/');
    return;
  }
  if (brand === 'salud' && !isMasterEntry) {
    // No Salud account system is live yet. Never imply clinical access or route a patient to a tenant.
    document.getElementById('banner-success').classList.remove('is-visible');
    view('first');
    document.getElementById('access-help').replaceChildren(document.createTextNode('Temporu Salud aún no está disponible. '));
    const link = document.createElement('a'); link.href='/app/'; link.textContent='Ir a Temporu Negocios';
    document.getElementById('access-help').append(link);
    button.disabled = true;
    return;
  }
  location.replace(destination);
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !data || data.kind !== 'supabase') return;
  clearErrors();
  const userEmail = email.value.trim();
  const secret = password.value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) { error('email','Escribe un correo válido.'); email.focus(); return; }
  if (secret.length < 6) { error('pass','La contraseña lleva al menos 6 caracteres.'); password.focus(); return; }
  setBusy(true);
  try {
    const response = await data.signIn(userEmail,secret);
    if (!response?.user) {
      setBusy(false);
      error('pass','El correo o la contraseña no coinciden. Revísalos o recupera tu acceso.');
      return;
    }
    const master = await verifyMaster();
    success(master);
  } catch {
    setBusy(false);
    error('pass','No se pudo iniciar sesión. Revisa tu conexión e inténtalo nuevamente.');
  }
});
for (const input of [email,password]) input.addEventListener('input',()=>input.removeAttribute('aria-invalid'));
try {
  // The visual theme is not an authorization signal. No email/role lookup before auth.
  ui.transformTo(brand,{instant:true, noMascotSwap:false});
  ui.setCapability('generic');
  mascot?.playIntro();
  data = createData();
  if (data.kind !== 'supabase') throw new Error('No hay conexión de autenticación.');
  button.disabled = false;
} catch {
  button.disabled = true;
  error('pass','No se pudo conectar con Temporu. Vuelve a cargar la página.');
}
