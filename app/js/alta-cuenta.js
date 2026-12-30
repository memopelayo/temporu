/** Pantallas del alta: cuenta del cliente y avisos de la cuenta master.
 *  El master anota el correo y escribe el código de 6 dígitos.
 *  La contraseña la crea el cliente en su teléfono. */
import { mascotHtml } from './brand.js?v=2357325906';
import { ic } from './icons.js?v=9435651878';
import { esc } from './util.js?v=4eeeb7f0e3';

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
    + '<p class="sub">Anota el correo para iniciar el alta. Puedes retomar el proceso desde el panel maestro sin esperar al cliente. El cliente recibe 6 dígitos, te los dicta para confirmar su correo y crea su contraseña en su teléfono; aquí no se pide ni se ve esa contraseña.</p>'
    + '<form class="form" id="cuenta-form">'
    + '<div class="f"><label for="client-email">Correo del cliente</label><div class="inp">'
    + '<input id="client-email" data-testid="client-email" type="email" autocomplete="off" inputmode="email" value="' + esc(email || '') + '"></div></div>'
    + '<p class="err" id="err" hidden></p>'
    + '<button type="submit" class="btn primary" data-testid="send-link">Enviar código</button>'
    + '</form>'
    + '<button type="button" class="btn ghost" data-home>Volver</button>'
    + '</div></div>';
}

function renderEspera(email, timedOut) {
  const title = timedOut ? 'Sigue sin confirmarse' : 'Escribe el código';
  const body = timedOut
    ? 'Todavía no confirmamos el correo de <strong>' + esc(email) + '</strong>. Pide de nuevo los 6 dígitos o reenvía el código.'
    : 'A <strong>' + esc(email) + '</strong> se solicitó el correo de Temporu. Si tienes el código, escríbelo aquí; también puedes volver al panel y retomar el alta después.';
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))" data-testid="' + (timedOut ? 'wait-timeout' : 'wait-confirm') + '">'
    + '<div class="hello">' + mascotHtml(52, 'mascot-espera', 'poses/general-avisos.webp')
    + '<div class="copy"><div class="eyebrow">Mismo lugar</div>'
    + '<h1 class="h1" style="margin-top:8px">' + title + '</h1></div></div>'
    + '<p class="sub">' + body + '</p>'
    + '<form class="form" id="otp-form">'
    + '<div class="f"><label for="otp-code">Código de 6 dígitos</label>'
    + '<div class="otp-boxes" data-otp-boxes>'
    + '<span data-otp-box aria-hidden="true">-</span><span data-otp-box aria-hidden="true">-</span><span data-otp-box aria-hidden="true">-</span>'
    + '<span data-otp-box aria-hidden="true">-</span><span data-otp-box aria-hidden="true">-</span><span data-otp-box aria-hidden="true">-</span>'
    + '<input id="otp-code" class="otp otp-hidden" data-testid="otp-code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" enterkeyhint="done" aria-describedby="otp-help">'
    + '</div></div>'
    + '<p class="helper" id="otp-help">Son solo números. Puedes pegar el código completo.</p>'
    + '<p class="err" id="err" hidden></p>'
    + '<button type="submit" class="btn primary" data-testid="verify-otp">Confirmar código</button>'
    + '</form>'
    + (timedOut
      ? ''
      : '<p class="note" data-testid="wait-status">' + ic('info', 16) + '<span>Si el cliente confirma desde su teléfono, esta pantalla avanza sola.</span></p>')
    + '<div class="btn-row">'
    + '<button type="button" class="btn outline" data-resend data-testid="resend-link">Reenviar código</button>'
    + '<button type="button" class="btn ghost" data-fix-email data-testid="fix-email">Corregir correo</button>'
    + '</div>'
    + '<button type="button" class="btn ghost" data-home>Volver y retomar después</button>'
    + '<p class="helper">Si no llega, revisen spam. El código es el del correo de Temporu.</p>'
    + '</div></div>';
}

export function mailNoteHtml(mail, email) {
  if (!mail || !email) return '';
  if (mail.sent) {
    return '<p class="note" data-testid="mail-note">' + ic('check', 16) + '<span>Le mandamos el resumen a ' + esc(email)
      + '. Lleva la cuenta, las ligas y lo que quedó del negocio. Si aún no crea su contraseña, le llega otro correo de Temporu para hacerlo en su teléfono.</span></p>';
  }
  if (mail.reason === 'not_configured') {
    return '<p class="note" data-testid="mail-note">' + ic('info', 16) + '<span>El resumen para ' + esc(email)
      + ' quedó listo, pero el envío de correo está desactivado en este servidor. Cuando se active, le llega la cuenta, las ligas y lo que quedó configurado. La contraseña no va en ese correo.</span></p>';
  }
  return '<p class="note" data-testid="mail-note">' + ic('info', 16) + '<span>No se pudo enviar el resumen a ' + esc(email)
    + '. El negocio sí quedó creado. Revisa el correo más tarde o comparte las ligas a mano. La contraseña no va en ese correo.</span></p>';
}
