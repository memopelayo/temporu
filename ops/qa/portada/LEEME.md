# Portada temporu.com · Negocios y Salud

Sitio estático (HTML + CSS + JavaScript sin dependencias ni build).

- `index.html`: estructura y todos los textos.
- `styles.css`: estilos, paleta (variables CSS) y responsive (360–1600 px).
- `main.js`: carruseles independientes (flechas, puntos, teclado, deslizamiento táctil, avance automático con pausa).
- `img/`: escenas en WebP y `temporu-logo.svg`.
- `MAPA-IMAGENES.md` / `.csv`: relación imagen ↔ texto. Cada imagen se llama `img/<id>.webp` y su diapositiva lleva `data-slide-id="<id>"`.

Pendiente de conectar (marcados con `data-todo` y `href="#"`): Iniciar sesión, Ayuda, Términos y Privacidad.
Botones de división: `/negocios` y `/salud`.
Tiene `<meta name="robots" content="noindex, nofollow">`: quitarlo al publicar.
