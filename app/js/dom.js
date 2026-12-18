/** Toasts, hojas y color de la marca. */

let toastTimer = 0;

export function toast(html) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.innerHTML = html;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
}

export function openSheet(html) {
  const bg = document.getElementById('sheetbg');
  if (!bg) return;
  bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
  bg.hidden = false;
}

export function closeSheet() {
  const bg = document.getElementById('sheetbg');
  if (bg) {
    bg.hidden = true;
    bg.innerHTML = '';
  }
}

export function bindSheet(handler) {
  const bg = document.getElementById('sheetbg');
  if (!bg) return;
  bg.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if ((btn && btn.hasAttribute('data-sheet-no')) || e.target === bg) {
      closeSheet();
      return;
    }
    if (btn) handler(btn, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
  });
}

export function applyTheme(giro, brandColor) {
  const p = (giro && giro.palette) || {};
  const chosen = brandColor || p.acc || '#1B4332';
  const publicPage = document.body.dataset.page === 'reservar' || document.body.dataset.page === 'cita';
  const map = {
    '--ink': '#162A22',
    '--ink2': '#1B4332',
    '--cream': '#F9F9F7',
    '--paper': '#FFFFFF',
    '--line': '#E6E4DF',
    '--muted': '#5A5E5B',
    '--muted2': '#8E928F',
    '--soft': '#F4EFE6',
    '--soft2': '#F7F4EE',
    '--acc': publicPage ? chosen : '#E07A5F',
    '--brand-accent': chosen,
    '--on-ink2': '#E4EFE8',
    '--text2': '#5A5E5B',
    '--forest': '#1B4332',
    '--coral': '#E07A5F',
  };
  const style = document.documentElement.style;
  Object.keys(map).forEach((k) => style.setProperty(k, map[k]));
  document.body.dataset.giro = giro ? giro.id : '';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', map['--cream']);
}

export async function fileToLogo(file) {
  if (!file) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('logo'));
      el.src = url;
    });
    const max = 256;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }
}
