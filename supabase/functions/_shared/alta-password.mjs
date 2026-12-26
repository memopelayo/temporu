/**
 * Alta: el cliente crea su contraseña en su teléfono.
 * El servidor genera una clave aleatoria que nadie ve ni se envía.
 * Las cuentas ya confirmadas no se reinician.
 */

export const PASSWORD_PENDING_KEY = 'temporu_password_pending';

export function passwordPending(user) {
  return !!(user && user.app_metadata && user.app_metadata[PASSWORD_PENDING_KEY] === true);
}

export function pendingAppMetadata(existing) {
  const current = existing && typeof existing === 'object' ? existing : {};
  return Object.assign({}, current, { [PASSWORD_PENDING_KEY]: true });
}

export function clearedAppMetadata(existing) {
  const current = existing && typeof existing === 'object' ? existing : {};
  return Object.assign({}, current, { [PASSWORD_PENDING_KEY]: false });
}

export function altaAccountReady(user, row) {
  const confirmed = !!(user && user.email_confirmed_at) || !!(row && row.confirmed_at);
  if (!confirmed) return false;
  if (passwordPending(user)) return false;
  return true;
}

export function passwordOk(password) {
  const value = String(password || '');
  return value.length >= 8 && value.length <= 72 && /\p{Lu}/u.test(value);
}

export function randomSignupPassword(randomBytes) {
  const bytes = randomBytes || defaultRandomBytes(32);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
  const token = btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const password = 'A' + token + '9z';
  if (!passwordOk(password)) throw new Error('No se pudo completar.');
  return password;
}

function defaultRandomBytes(size) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function startDecision(row, user, masterId) {
  if (row && row.master_id !== masterId) return { action: 'conflict' };
  if (row && altaAccountReady(user, row)) return { action: 'already_ready', userId: row.user_id };
  if (row && user && user.email_confirmed_at && passwordPending(user)) {
    return { action: 'need_password', userId: row.user_id };
  }
  if (row) return { action: 'resend_confirm', userId: row.user_id };
  return { action: 'create' };
}
