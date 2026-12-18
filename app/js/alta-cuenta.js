/** Pantallas del alta: cuenta del cliente y avisos de la cuenta master.
 *  La contraseña solo vive en el campo, el tiempo de enviarla al servidor. */
import { mountPassRules, passRulesHtml } from './auth.js';
import { mascotHtml } from './brand.js';
import { ic } from './icons.js';
import { esc } from './util.js';

export { mountPassRules };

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
  if (phase === 'codigo') return renderCodigo(email);
  return renderDatos(email);
}

function renderDatos(email) {
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))" data-testid="client-account">'
    + '<div class="hello">' + mascotHtml(52, 'mascot-cliente', 'poses/general-maletin.webp')
    + '<div class="copy"><div class="eyebrow">Cuenta del cliente</div>'
    + '<h1 class="h1" style="margin-top:8px">Su correo y su contraseña</h1></div></div>'
    + '<p class="sub">La elige el cliente, aquí mismo. Mostrar u ocultar es para que decida si la ves. Después le llega un código numérico a su correo: te lo dicta y se escribe en esta pantalla.</p>'
    + '<form class="form" id="cuenta-form">'
    + '<div class="f"><label for="client-email">Correo del cliente</label><div class="inp">'
    + '<input id="client-email" data-testid="client-email" type="email" autocomplete="off" inputmode="email" value="' + esc(email || '') + '"></div></div>'
    + '<div class="f"><label for="client-pass">Contraseña que elige</label><div class="inp">'
    + '<input id="client-pass" data-testid="client-pass" type="password" autocomplete="new-password">'
    + '<button type="button" class="reveal" data-reveal="client-pass" aria-pressed="false" data-testid="toggle-password" aria-label="Mostrar contraseña">'
    + ic('eye', 16) + '<span data-reveal-label>Mostrar</span></button></div>'
    + passRulesHtml()
    + '</div>'
    + '<p class="err" id="err" hidden></p>'
    + '<button type="submit" class="btn primary" data-testid="send-code">Enviar código</button>'
    + '</form>'
    + '<button type="button" class="btn ghost" data-home>Volver</button>'
    + '</div></div>';
}

function renderCodigo(email) {
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))" data-testid="client-code">'
    + '<div class="hello">' + mascotHtml(52, 'mascot-codigo', 'poses/general-avisos.webp')
    + '<div class="copy"><div class="eyebrow">Mismo lugar</div>'
    + '<h1 class="h1" style="margin-top:8px">El código del correo</h1></div></div>'
    + '<p class="sub">A <strong>' + esc(email) + '</strong> le llega un código de 6 números, no un enlace. Que te lo dicte y lo escribes aquí. No hay que salir de esta pantalla ni volver a entrar.</p>'
    + '<form class="form" id="codigo-form">'
    + '<div class="f"><label for="client-code">Código</label><div class="inp">'
    + '<input id="client-code" class="otp" data-testid="client-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*"></div></div>'
    + '<p class="err" id="err" hidden></p>'
    + '<button type="submit" class="btn primary" data-testid="confirm-code">Confirmar correo</button>'
    + '</form>'
    + '<div class="btn-row">'
    + '<button type="button" class="btn outline" data-resend data-testid="resend-code">Pedir otro código</button>'
    + '<button type="button" class="btn ghost" data-fix-email data-testid="fix-email">Corregir correo o contraseña</button>'
    + '</div>'
    + '<p class="note">' + ic('info', 16) + '<span>Si no llega, revisen spam. El código caduca pronto.</span></p>'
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
