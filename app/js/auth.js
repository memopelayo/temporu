/** Entrada con correo y contraseña.
 *  No se ofrece crear cuenta aquí: el cliente se registra en el alta,
 *  con la sesión master todavía abierta. */
import { mascotHtml } from './brand.js?v=2357325906';
import { ic } from './icons.js?v=9435651878';
import { esc } from './util.js?v=4eeeb7f0e3';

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

export function passwordRules(password) {
  const value = String(password || '');
  return {
    length: value.length >= 8 && value.length <= 72,
    upper: /\p{Lu}/u.test(value),
  };
}

export function passRulesHtml() {
  return '<ul class="pass-rules" id="pass-rules" data-testid="pass-rules" aria-label="Requisitos de la contraseña">'
    + PASS_RULES.map(([id, label]) => '<li class="pass-rule" data-rule="' + id + '" data-met="0" data-testid="pass-rule-' + id + '" aria-label="Falta. ' + label + '">'
      + '<span class="pass-light" aria-hidden="true"></span><span>' + label + '</span></li>').join('')
    + '</ul>';
}

export function paintPassRules(password) {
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

export function passwordRuleMessage(rules) {
  if (!rules.length && !rules.upper) {
    return 'La contraseña debe tener al menos 8 caracteres y una mayúscula.';
  }
  if (!rules.length) return 'La contraseña debe tener entre 8 y 72 caracteres.';
  return 'La contraseña debe tener al menos una mayúscula.';
}

export function mountPassRules(input) {
  if (!input || !document.getElementById('pass-rules')) return;
  const sync = () => {
    const rules = paintPassRules(input.value || '');
    if (rules.length && rules.upper) {
      const el = document.getElementById('err');
      if (el && !el.hidden && /debe tener/.test(el.textContent || '')) {
        el.hidden = true;
        el.textContent = '';
      }
    }
  };
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
}

export function promptAuth(data, options) {
  // The shared login is a standalone document: its styles do not affect the agenda.
  // Only redirect known, same-origin application entries; preserve legacy/local preview.
  const entry = location.pathname;
  const known = ['/app/','/app','/app/index.html','/alta/','/alta','/alta/index.html','/app/admin/','/app/admin','/app/admin/index.html'];
  if (data.kind === 'supabase' && known.includes(entry) &&
      !new URLSearchParams(location.search).has('legacyAuth') &&
      !new URLSearchParams(location.search).has('vista')) {
    const next = new URL('/app/login/', location.origin);
    next.searchParams.set('return', entry + location.search);
    location.replace(next.href);
    return new Promise(() => {});
  }
  const app = document.getElementById('app');
  const opts = options || {};
  const eyebrow = opts.eyebrow || 'Dueño';
  const title = opts.title || 'Entra a tu agenda';
  const subtitle = opts.subtitle || 'Usa el correo del negocio. Quien reserva entra sin cuenta y sin tarjeta.';
  return new Promise((resolve) => {
    function setErr(msg) {
      const el = document.getElementById('err');
      if (!el) return;
      el.hidden = !msg;
      el.textContent = msg || '';
    }

    function draw() {
      app.innerHTML = '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))">'
        + '<div class="hello">' + mascotHtml(52, 'mascot-auth', 'poses/general-maletin.webp')
        + '<div class="copy"><div class="eyebrow">' + esc(eyebrow) + '</div><h1 class="h1" style="margin-top:8px">'
        + esc(title) + '</h1></div></div>'
        + '<p class="sub">' + esc(subtitle) + '</p>'
        + '<form class="form" id="auth-form">'
        + '<div class="f"><label for="auth-email">Correo</label><div class="inp">'
        + '<input id="auth-email" data-testid="auth-email" type="email" autocomplete="username" inputmode="email"></div></div>'
        + '<div class="f"><label for="auth-pass">Contraseña</label><div class="inp">'
        + '<input id="auth-pass" data-testid="auth-pass" type="password" autocomplete="current-password"></div></div>'
        + '<p class="err" id="err" hidden></p>'
        + '<button type="submit" class="btn primary" data-testid="auth-submit">Entrar</button></form>'
        + (data.kind === 'supabase' ? '<a class="btn ghost" href="/alta/recuperar.html" data-testid="forgot-password">Olvidé mi contraseña</a>' : '')
        + '</div></div>';
    }

    async function onSubmit(event) {
      if (!event.target || event.target.id !== 'auth-form') return;
      event.preventDefault();
      const email = (document.getElementById('auth-email').value || '').trim();
      const password = document.getElementById('auth-pass').value || '';
      const button = event.target.querySelector('button');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setErr('Escribe un correo válido.');
        return;
      }
      if (password.length < 6) {
        setErr('La contraseña lleva al menos 6 caracteres.');
        return;
      }
      if (button) button.setAttribute('disabled', 'disabled');
      try {
        const res = await data.signIn(email, password);
        if (res && res.user) {
          app.removeEventListener('submit', onSubmit);
          resolve(res.user);
          return;
        }
        setErr((res && res.message) || 'No se pudo entrar.');
      } catch (err) {
        setErr(err.message || 'No se pudo entrar.');
      }
      if (button) button.removeAttribute('disabled');
    }

    app.addEventListener('submit', onSubmit);
    draw();
  });
}
