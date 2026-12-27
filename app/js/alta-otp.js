/** Entrada del código de 6 dígitos en el alta. No toca la sesión master. */

export function normalizeOtp(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

export function otpOk(value) {
  return /^\d{6}$/.test(normalizeOtp(value));
}

export function mountAltaOtp(root, onComplete) {
  const input = root && root.querySelector('#otp-code');
  if (!input) return;
  const apply = (raw) => {
    const next = normalizeOtp(raw);
    if (input.value !== next) input.value = next;
    if (otpOk(next) && typeof onComplete === 'function') onComplete(next);
  };
  input.addEventListener('input', () => apply(input.value));
  input.addEventListener('paste', (event) => {
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    const digits = normalizeOtp(text);
    if (!digits) return;
    event.preventDefault();
    apply(digits);
  });
  try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
}
