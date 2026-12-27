/** Entrada del código de 6 dígitos en el alta. No toca la sesión master. */

export function normalizeOtp(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

export function otpOk(value) {
  return /^\d{6}$/.test(normalizeOtp(value));
}

function hideOtpErr() {
  const el = document.getElementById('err');
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}

function paintBoxes(root, value, error) {
  const digits = normalizeOtp(value);
  const boxes = root.querySelectorAll('[data-otp-box]');
  boxes.forEach((box, i) => {
    const ch = digits[i] || '';
    box.textContent = ch || '-';
    box.classList.toggle('is-filled', !!ch);
    box.classList.toggle('is-active', digits.length === i || (digits.length === 6 && i === 5));
    box.classList.toggle('is-error', !!error);
  });
}

export function setOtpError(root, on) {
  const input = root && root.querySelector('#otp-code');
  paintBoxes(root, input ? input.value : '', !!on);
}

export function mountAltaOtp(root, onComplete) {
  const input = root && root.querySelector('#otp-code');
  if (!input) return;
  let lastSubmitted = '';
  const apply = (raw) => {
    const next = normalizeOtp(raw);
    // Reescribe solo si hay que limpiar letras o espacios. En iOS, asignar
    // el mismo valor durante el evento input puede vaciar el campo.
    if (String(raw || '') !== next && input.value !== next) input.value = next;
    paintBoxes(root, next, false);
    if (!otpOk(next)) {
      lastSubmitted = '';
      if (next) hideOtpErr();
      return;
    }
    hideOtpErr();
    if (next === lastSubmitted) return;
    lastSubmitted = next;
    if (typeof onComplete === 'function') onComplete(next);
  };
  input.addEventListener('input', () => apply(input.value));
  input.addEventListener('change', () => apply(input.value));
  input.addEventListener('paste', (event) => {
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    const digits = normalizeOtp(text);
    if (!digits) return;
    event.preventDefault();
    input.value = digits;
    apply(digits);
  });
  root.querySelector('[data-otp-boxes]')?.addEventListener('click', () => {
    try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
  });
  paintBoxes(root, input.value, false);
  try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
}
