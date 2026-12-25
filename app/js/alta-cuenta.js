/** Pantallas del alta: cuenta del cliente y avisos de la cuenta master.
 *  El master solo anota el correo. La contraseña la crea el cliente en su teléfono. */
import { mascotHtml } from './brand.js';
import { ic } from './icons.js';
import { esc } from './util.js';

export function renderNoMaster(email, pending) {
  const who = email ? ' (' + esc(email) + ')' : '';
  const body = pending
    ? 'Falta activar la lista de masters en la base. Hasta entonces nadie puede dar de alta un negocio, ni esta cuenta' + who + '.'
    : 'Esta cuenta' + who + ' no puede dar de alta un negocio. Solo entran las cuentas que estén en la lista de masters. Si esta es la tuya, hay que agregarla en la base. El código no trae un correo escrito.';
  return '<div class="scroll"><div class="pad" style="padding-top:calc(36px + var(--sat))" data-testid="not-master">'
    + '<div class="confirm-hero">' + mascotHtml(96, 'mascot-not-master', 'poses/general-avisos.webp') + '</div>'
    + '<h1 class="h1">Esta cuenta no da de alta</h1>'
    + '<p class="sub">' + body + '</p>'
    + '<div class="btn-row"><button type="button" class="btn primary" data-sign-out data-testid="sign-out">Cerrar sesión</button></div>'
    + '</div></div>';
}

export function renderCuenta(phase, email) {
  if (phase === 'espera') return renderEspera(email, false);
  if (phase === 'espera-tiempo') return renderEspera(email, true);
  return renderDatos(email);
}

function renderDatos(email) {
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))" data-testid="client-account">'
    + '<div class="hello">' + mascotHtml(52, 'mascot-cliente', 'poses/general-maletin.webp')
    + '<div class="copy"><div class="eyebrow">Cuenta del cliente</div>'
    + '<h1 class="h1" style="margin-top:8px">El correo del cliente</h1></div></div>'
    + '<p class="sub">Anota el correo. Temporu le manda un enlace. Lo abre en su teléfono, confirma y crea su contraseña ahí. En este aparato no se pide ni se ve esa contraseña.</p>'
    + '<form class="form" id="cuenta-form">'
    + '<div class="f"><label for="client-email">Correo del cliente</label><div class="inp">'
    + '<input id="client-email" data-testid="client-email" type="email" autocomplete="off" inputmode="email" value="' + esc(email || '') + '"></div></div>'
    + '<p class="err" id="err" hidden></p>'
    + '<button type="submit" class="btn primary" data-testid="send-link">Enviar correo</button>'
    + '</form>'
    + '<button type="button" class="btn ghost" data-home>Volver</button>'
    + '</div></div>';
}

function renderEspera(email, timedOut) {
  const title = timedOut ? 'Sigue sin terminar' : 'Estamos esperando al cliente';
  const body = timedOut
    ? 'Pasaron los 3 minutos y todavía no vemos que <strong>' + esc(email) + '</strong> haya confirmado el correo y creado su contraseña. Si ya lo hizo, reintenta. Si el correo no llegó, lo volvemos a mandar.'
    : 'A <strong>' + esc(email) + '</strong> le llegó el correo de Temporu. Que lo abra en su teléfono, confirme y cree su contraseña. Esta pantalla se queda aquí y avanza sola. No tiene que entrar en este aparato.';
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))" data-testid="' + (timedOut ? 'wait-timeout' : 'wait-confirm') + '">'
    + '<div class="hello">' + mascotHtml(52, 'mascot-espera', 'poses/general-avisos.webp')
    + '<div class="copy"><div class="eyebrow">Mismo lugar</div>'
    + '<h1 class="h1" style="margin-top:8px">' + title + '</h1></div></div>'
    + '<p class="sub">' + body + '</p>'
    + (timedOut
      ? ''
      : '<p class="wait-clock" id="wait-clock" data-testid="wait-clock" aria-live="polite" aria-atomic="true">3:00</p>'
        + '<p class="note" data-testid="wait-status">' + ic('info', 16) + '<span>Revisando cada pocos segundos. No hace falta recargar.</span></p>')
    + '<p class="err" id="err" hidden></p>'
    + '<div class="btn-row">'
    + (timedOut
      ? '<button type="button" class="btn primary" data-retry data-testid="retry-wait">Reintentar</button>'
        + '<button type="button" class="btn outline" data-resend data-testid="resend-link">Volver a mandar el correo</button>'
      : '')
    + '<button type="button" class="btn ghost" data-fix-email data-testid="fix-email">Corregir correo</button>'
    + '</div>'
    + (timedOut ? '' : '<p class="helper">Si no llega, revisen spam. El enlace es el del correo de Temporu.</p>')
    + '</div></div>';
}

export function mailNoteHtml(mail, email) {
  if (!mail || !email) return '';
  if (mail.sent) {
    return '<p class="note" data-testid="mail-note">' + ic('check', 16) + '<span>Le mandamos el resumen a ' + esc(email)
      + '. Lleva la cuenta, las ligas y lo que quedó del negocio. La contraseña no va en ese correo.</span></p>';
  }
  return '<p class="note" data-testid="mail-note">' + ic('info', 16) + '<span>El resumen para ' + esc(email)
    + ' está preparado y no se mandó: el envío sigue apagado. Cuando se active, le llega la cuenta, las ligas, la dirección y lo que quedó configurado. La contraseña no va en ese correo.</span></p>';
}
