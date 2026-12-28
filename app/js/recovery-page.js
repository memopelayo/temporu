import { supabaseConfig } from './data/config.js?v=aca6cf2e39';
import { createRecovery, parseRecovery } from './password-recovery.js?v=456a9f7d32';
import { passwordRules, passwordRuleMessage, passRulesHtml, mountPassRules } from './auth.js?v=c3f9de5d18';
import { ic } from './icons.js?v=9435651878';

const root = document.getElementById('app');
let info = parseRecovery(location.hash || location.search);
history.replaceState(null, '', location.pathname);
let recovery;
let verified = false;
function draw(title, html) {
  root.innerHTML = '<div class="scroll"><div class="pad"><h1 class="h1"></h1>' + html + '</div></div>';
  root.querySelector('h1').textContent = title;
}
function message(value) { root.querySelector('[role=status]').textContent = value; }
const back = '<a class="btn ghost" href="/app/">Volver a iniciar sesión</a>';
const request = '<a class="btn outline" href="/alta/recuperar.html">Solicitar otro enlace</a>';
function form(label, fields) {
  return '<form class="form">' + fields + '<p role="status" aria-live="polite"></p><button class="btn primary" type="submit">' + label + '</button></form>' + back;
}
function bindReveal() {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reveal]');
    if (!button || !root.contains(button)) return;
    const input = document.getElementById(button.getAttribute('data-reveal'));
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', show ? 'true' : 'false');
    button.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    const label = button.querySelector('[data-reveal-label]');
    if (label) label.textContent = show ? 'Ocultar' : 'Mostrar';
  });
}
async function run() {
  bindReveal();
  if (info.kind === 'invalid') { draw('Este enlace ya no está disponible', '<p class="sub">Pide otro enlace para crear o cambiar tu contraseña. Ábrelo en este teléfono.</p>' + request); return; }
  try { recovery = await createRecovery(supabaseConfig, location.origin); }
  catch (_) { info = null; draw('No se pudo abrir esta página', '<p class="sub">Entra desde el sitio de Temporu para crear o recuperar tu contraseña.</p>'); return; }
  const resetting = info.kind !== 'request';
  if (resetting) {
    draw('Crea tu contraseña', form('Guardar contraseña',
      '<div class="f"><label for="pass">Nueva contraseña</label><div class="inp"><input id="pass" type="password" autocomplete="new-password" required minlength="8" maxlength="72">'
      + '<button type="button" class="reveal" data-reveal="pass" aria-pressed="false" aria-label="Mostrar contraseña">' + ic('eye', 16) + '<span data-reveal-label>Mostrar</span></button></div>'
      + passRulesHtml() + '</div>'
      + '<div class="f"><label for="repeat">Confirma tu contraseña</label><div class="inp"><input id="repeat" type="password" autocomplete="new-password" required minlength="8" maxlength="72">'
      + '<button type="button" class="reveal" data-reveal="repeat" aria-pressed="false" aria-label="Mostrar contraseña">' + ic('eye', 16) + '<span data-reveal-label>Mostrar</span></button></div></div>'
      + '<p class="helper">8 caracteres como mínimo, máximo 72, y una mayúscula.</p>'));
    mountPassRules(document.getElementById('pass'));
  } else {
    draw('Crea o recupera tu contraseña', form('Enviar enlace', '<p class="sub">Escribe el correo de tu cuenta. Te llega un enlace de Temporu para elegir tu contraseña en este teléfono. Nadie más la ve.</p><div class="f"><label for="email">Correo de tu cuenta</label><div class="inp"><input id="email" type="email" autocomplete="email" required maxlength="320"></div></div>'));
  }
  const f = root.querySelector('form');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (!resetting) {
        await recovery.request(f.querySelector('#email').value.trim());
        draw('Revisa tu correo', '<p class="sub">Si existe una cuenta con ese correo, te llega un enlace de Temporu para crear o cambiar tu contraseña. Revisa también spam. Ábrelo en este teléfono.</p>');
        return;
      }
      const pass = f.querySelector('#pass').value;
      const rules = passwordRules(pass);
      if (!rules.length || !rules.upper) { message(passwordRuleMessage(rules)); return; }
      if (pass !== f.querySelector('#repeat').value) { message('Las contraseñas no coinciden.'); return; }
      if (!verified) { await recovery.verify(info); info = null; verified = true; }
      await recovery.update(pass);
      await recovery.completeAlta();
      await recovery.finish();
      draw('Contraseña lista', '<p class="sub">Ya puedes entrar con tu correo y la contraseña que acabas de crear. Si el alta del negocio sigue en otro aparato, ahí continúa.</p>' + back);
    } catch (err) { message(err.message || 'Intenta nuevamente.'); }
    finally { btn.disabled = false; }
  });
}
run();
