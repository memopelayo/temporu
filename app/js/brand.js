/** Rutas de la marca Temporu, resueltas desde este módulo.
 *  Sirve en /app/, /alta/, /app-citas/admin/ y en las páginas públicas de la raíz. */

export function brandSrc(file) {
  return new URL('../assets/brand/' + file, import.meta.url).href;
}

export function mascotHtml(size, testid, file, cls) {
  const h = size || 68;
  const src = brandSrc(file || 'mascot-temporu-verde.webp');
  return '<img class="' + (cls || 'mascot') + '" data-testid="' + (testid || 'mascot') + '" alt="" src="' + src + '" height="' + h + '" style="height:' + h + 'px">';
}

export function sealHtml() {
  return '<footer class="temporu-seal" data-testid="temporu-seal"><img src="' + brandSrc('app-icon-temporu-192.png') + '" alt="" width="16" height="16"><span>Hecho con Temporu</span></footer>';
}
