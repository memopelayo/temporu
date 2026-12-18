/** Entrada del dueño. Solo se muestra cuando la agenda habla con Supabase. */
import { mascotHtml } from './brand.js';
import { ic } from './icons.js';
import { esc } from './util.js';

export function showBlocked(message) {
  const app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = '<div class="scroll"><div class="pad" style="padding-top:calc(48px + var(--sat))"><div class="eyebrow">Temporu</div>'
    + '<h1 class="h1" style="margin-top:8px">No se conectó</h1><p class="sub">' + esc(message) + '</p></div></div>';
}

const PASS_RULES = [
  ['length', 'Al menos 8 caracteres'],
  ['upper', 'Al menos una mayúscula'],
];

function passwordRules(password) {
  const value = String(password || '');
  return {
    length: value.length >= 8,
    upper: /\p{Lu}/u.test(value),
  };
}

function passRulesHtml() {
  return '<ul class="pass-rules" id="pass-rules" data-testid="pass-rules" aria-label="Requisitos de la contraseña">'
    + PASS_RULES.map(([id, label]) => '<li class="pass-rule" data-rule="' + id + '" data-met="0" data-testid="pass-rule-' + id + '" aria-label="Falta. ' + label + '">'
      + '<span class="pass-light" aria-hidden="true"></span><span>' + label + '</span></li>').join('')
    + '</ul>';
}

function paintPassRules(password) {
  const rules = passwordRules(password);
  const root = document.getElementById('pass-rules');
  if (!root) return rules;
  for (const [id, label] of PASS_RULES) {
    const li = root.querySelector('[data-rule="' + id + '"]');
    if (!li) continue;
    const met = !!rules[id];
    if ((li.getAttribute('data-met') === '1') === met) continue;
    li.classList.toggle('is-met', met);
    li.setAttribute('data-met', met ? '1' : '0');
    li.setAttribute('aria-label', (met ? 'Cumple. ' : 'Falta. ') + label);
    const light = li.querySelector('.pass-light');
    if (light) light.innerHTML = met ? ic('check', 11, '#ffffff') : '';
  }
  return rules;
}

function passwordRuleMessage(rules) {
  if (!rules.length && !rules.upper) {
    return 'La contraseña debe tener al menos 8 caracteres y una mayúscula.';
  }
  if (!rules.length) return 'La contraseña debe tener al menos 8 caracteres.';
  return 'La contraseña debe tener al menos una mayúscula.';
}

export function promptAuth(data) {
  const app = document.getElementById('app');
  return new Promise((resolve) => {
    let mode = 'entrar';
    let rememberedEmail = '';

    function setErr(msg) {
      const el = document.getElementById('err');
      if (!el) return;
      el.hidden = !msg;
      el.textContent = msg || '';
    }

    function drawCheckEmail() {
      app.innerHTML = '<div class="scroll"><div class="pad auth-check" data-testid="auth-check-email" style="padding-top:calc(36px + var(--sat))">'
        + '<div class="confirm-hero">' + mascotHtml(96, 'mascot-auth-check', 'poses/general-avisos.webp') + '</div>'
        + '<h1 class="h1">Revisa tu correo</h1>'
        + '<p class="sub">Te mandamos un enlace para confirmar tu cuenta. Ábrelo y luego entra con la misma contraseña.</p>'
        + '<p class="note">' + ic('info', 16) + '<span>Si el correo no llegó, revisa la carpeta de spam.</span></p>'
        + '<div class="btn-row"><button type="button" class="btn primary" data-auth="modo" data-mode="entrar" data-testid="auth-have-account">Ya tengo cuenta</button></div>'
        + '</div></div>';
    }

    function draw() {
      if (mode === 'correo') {
        drawCheckEmail();
        return;
      }
      const crear = mode === 'crear';
      app.innerHTML = '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))">'
        + '<div class="hello">' + mascotHtml(52, 'mascot-auth', 'poses/general-maletin.webp')
        + '<div class="copy"><div class="eyebrow">Dueño</div><h1 class="h1" style="margin-top:8px">'
        + (crear ? 'Crea tu cuenta' : 'Entra a tu agenda') + '</h1></div></div>'
        + '<p class="sub">' + (crear
          ? 'Esta cuenta es la del negocio. Quien reserva no crea cuenta ni deja tarjeta.'
          : 'Usa el correo del negocio. Quien reserva entra sin cuenta y sin tarjeta.') + '</p>'
        + '<form class="form" id="auth-form">'
        + '<div class="f"><label for="auth-email">Correo</label><div class="inp">'
        + '<input id="auth-email" data-testid="auth-email" type="email" autocomplete="username" inputmode="email" value="'
        + esc(rememberedEmail) + '"></div></div>'
        + '<div class="f"><label for="auth-pass">Contraseña</label><div class="inp">'
        + '<input id="auth-pass" data-testid="auth-pass" type="password" autocomplete="'
        + (crear ? 'new-password' : 'current-password') + '"></div>'
        + (crear ? passRulesHtml() : '')
        + '</div>'
        + '<p class="err" id="err" hidden></p>'
        + '<button type="submit" class="btn primary" data-auth="' + (crear ? 'crear' : 'entrar') + '" data-testid="auth-submit">'
        + (crear ? 'Crear cuenta' : 'Entrar') + '</button></form>'
        + '<button type="button" class="btn ghost" data-auth="modo" data-mode="' + (crear ? 'entrar' : 'crear') + '">'
        + (crear ? 'Ya tengo cuenta' : 'Primera vez en este negocio') + '</button>'
        + '</div></div>';
      bindPassRules();
    }

    function bindPassRules() {
      const input = document.getElementById('auth-pass');
      if (!input || !document.getElementById('pass-rules')) return;
      const sync = () => {
        const rules = paintPassRules(input.value || '');
        if (rules.length && rules.upper) {
          const el = document.getElementById('err');
          if (el && !el.hidden && /debe tener al menos/.test(el.textContent || '')) setErr('');
        }
      };
      input.addEventListener('input', sync);
      input.addEventListener('change', sync);
    }

    async function onClick(event) {
      const t = event.target.closest('[data-auth]');
      if (!t || !app.contains(t)) return;
      event.preventDefault();
      if (t.dataset.auth === 'modo') {
        mode = t.dataset.mode === 'crear' ? 'crear' : 'entrar';
        if (mode === 'crear') rememberedEmail = '';
        draw();
        return;
      }
      const email = (document.getElementById('auth-email').value || '').trim();
      const password = document.getElementById('auth-pass').value || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setErr('Escribe un correo válido.');
        return;
      }
      if (t.dataset.auth === 'crear') {
        const rules = paintPassRules(password);
        if (!rules.length || !rules.upper) {
          setErr(passwordRuleMessage(rules));
          return;
        }
      } else if (password.length < 6) {
        setErr('La contraseña lleva al menos 6 caracteres.');
        return;
      }
      t.setAttribute('disabled', 'disabled');
      try {
        const res = t.dataset.auth === 'crear'
          ? await data.signUp(email, password)
          : await data.signIn(email, password);
        if (res && res.pendingConfirmation) {
          rememberedEmail = email;
          mode = 'correo';
          draw();
          return;
        }
        if (res && res.user) {
          app.removeEventListener('click', onClick);
          resolve(res.user);
          return;
        }
        setErr((res && res.message) || 'No se pudo entrar.');
      } catch (err) {
        setErr(err.message || 'No se pudo entrar.');
      }
      t.removeAttribute('disabled');
    }

    app.addEventListener('click', onClick);
    draw();
  });
}
