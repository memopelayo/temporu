import { supabaseConfig } from './data/config.js?v=aca6cf2e39';
import { createInitialPassword, parseSetup } from './initial-password.js?v=7899700a84';
import { passwordRules, passwordRuleMessage, passRulesHtml, mountPassRules } from './auth.js?v=c3f9de5d18';
import { ic } from './icons.js?v=9435651878';

const root = document.getElementById('app');
let info = parseSetup(location.hash || location.search);
history.replaceState(null, '', location.pathname);
let setup;
let verified = false;

function draw(title, html) {
  root.innerHTML = '<div class="scroll"><div class="pad" style="padding-top:calc(36px + var(--sat))"><h1 class="h1"></h1>' + html + '</div></div>';
  root.querySelector('h1').textContent = title;
}

function message(value) {
  const el = root.querySelector('[role=status]');
  if (el) el.textContent = value || '';
}

function idleCopy() {
  return '<p class="sub">Qué bueno que estás aquí. Si te pidieron un código de 6 dígitos, dáselo a quien está dando de alta tu negocio. No hace falta abrir otra pantalla.</p>'
    + '<p class="sub">Cuando el correo quede confirmado, Temporu te manda un enlace para crear tu contraseña en este teléfono. Nadie más la ve.</p>'
    + '<div class="btn-row"><a class="btn primary" href="/alta/recuperar.html">Crear o recuperar mi contraseña</a></div>'
    + '<p class="helper">Si ya creaste tu contraseña, entra después en tu agenda con tu correo.</p>';
}

function passwordForm() {
  return '<p class="sub">Crea tu contraseña en este teléfono. Nadie más la ve. Escríbela dos veces.</p>'
    + '<form class="form">'
    + '<div class="f"><label for="pass">Tu contraseña</label><div class="inp">'
    + '<input id="pass" data-testid="setup-pass" type="password" autocomplete="new-password" required minlength="8" maxlength="72">'
    + '<button type="button" class="reveal" data-reveal="pass" aria-pressed="false" aria-label="Mostrar contraseña">' + ic('eye', 16) + '<span data-reveal-label>Mostrar</span></button>'
    + '</div>' + passRulesHtml() + '</div>'
    + '<div class="f"><label for="repeat">Confirma tu contraseña</label><div class="inp">'
    + '<input id="repeat" data-testid="setup-repeat" type="password" autocomplete="new-password" required minlength="8" maxlength="72">'
    + '<button type="button" class="reveal" data-reveal="repeat" aria-pressed="false" aria-label="Mostrar contraseña">' + ic('eye', 16) + '<span data-reveal-label>Mostrar</span></button>'
    + '</div></div>'
    + '<p class="helper">8 caracteres como mínimo, máximo 72, y una mayúscula.</p>'
    + '<p role="status" aria-live="polite"></p>'
    + '<button class="btn primary" type="submit" data-testid="setup-save">Guardar contraseña</button>'
    + '</form>';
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
  if (info.kind === 'idle') {
    draw('Tu cuenta de Temporu', idleCopy());
    return;
  }
  if (info.kind === 'invalid') {
    draw('Este enlace ya no está disponible',
      '<p class="sub">Pide que reenvíen el correo desde el alta. Si ya te dictaron el código de 6 dígitos, no hace falta este enlace.</p>'
      + '<p class="sub">Para crear tu contraseña, abre el correo de Temporu o entra a la página de contraseña.</p>'
      + '<div class="btn-row"><a class="btn primary" href="/alta/recuperar.html">Crear o recuperar mi contraseña</a></div>');
    return;
  }
  try { setup = await createInitialPassword(supabaseConfig, location.origin); }
  catch (_) {
    draw('No se pudo abrir', '<p class="sub">Este enlace solo funciona en el sitio de Temporu. Si te pidieron un código, dáselo a quien da de alta tu negocio.</p>'
      + '<div class="btn-row"><a class="btn outline" href="/alta/recuperar.html">Crear o recuperar mi contraseña</a></div>');
    return;
  }
  draw('Crea tu contraseña', passwordForm());
  mountPassRules(document.getElementById('pass'));
  const form = root.querySelector('form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    if (button.disabled) return;
    const pass = form.querySelector('#pass').value;
    const rules = passwordRules(pass);
    if (!rules.length || !rules.upper) { message(passwordRuleMessage(rules)); return; }
    if (pass !== form.querySelector('#repeat').value) { message('Las contraseñas no coinciden.'); return; }
    button.disabled = true;
    try {
      if (!verified) { await setup.verify(info); info = null; verified = true; }
      await setup.update(pass);
      await setup.complete();
      draw('Contraseña lista', '<p class="sub">Ya puedes entrar con tu correo y la contraseña que acabas de crear. El alta del negocio sigue en el otro aparato; no hace falta hacer nada más aquí.</p>');
    } catch (err) {
      message(err.message || 'Intenta nuevamente.');
    } finally {
      button.disabled = false;
    }
  });
}

run();
