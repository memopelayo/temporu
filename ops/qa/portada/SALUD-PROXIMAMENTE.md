# Temporu Salud · Página "Próximamente" (temporu.com/salud)

Página provisional y estática para la ruta `/salud`. Versión aprobada: B (los cuatro profesionales de Salud).

## Contenido del paquete
- `index.html`: estructura y textos finales. **No cambiar los textos.**
- `styles.css`: todos los estilos, adaptables a celular (sin frameworks).
- `img/`: imágenes en WebP con PNG de respaldo (se usan con `<picture>`).
  - `temporu-salud-logo` → logo del encabezado, arriba a la izquierda (ícono blanco + "temporu", **sin** la palabra "Salud").
  - `temporu-salud-psicologo` → Psicología
  - `temporu-salud-nutriologo` → Nutrición
  - `temporu-salud-fisio` → Fisioterapia
  - `temporu-salud-doctor` → Medicina
- `referencia/`: capturas de cómo debe verse en escritorio y celular.

No lleva JavaScript: la página no lo necesita.

## Cómo integrarla
1. Publicar el contenido de esta carpeta para que responda en `temporu.com/salud` (por ejemplo, en una carpeta `/salud/` del sitio). Las rutas de imágenes y CSS son relativas, así que funcionan si se mantiene la carpeta `img/` junto a `index.html`.
2. El logo y el botón "Volver a Temporu" apuntan a `/` (la portada). No cambiar ese destino.
3. Mantener `<meta name="robots" content="noindex, nofollow">` mientras sea página provisional.
4. La tipografía Plus Jakarta Sans (400 y 500) se carga desde Google Fonts.
5. No agregar formularios, campos de correo ni otros botones.

## Colores de Temporu Salud
| Uso | HEX |
|---|---|
| Primario | #1F4E6E |
| Acento | #5B8DB8 |
| Superficie | #EAF1F6 |
| Tinta (textos) | #14293A |
| Líneas | #D6E2EB |
| Puntos inactivos | #B9CFDE |
| Letras del logo (espresso) | #3A332D |
| Fondo general | #F9F9F7 |

## Textos (ya incluidos)
- Distintivo: Próximamente
- Título: Estamos preparando algo bueno para tu consultorio.
- Descripción: Una nueva forma de organizar tus consultas, pacientes y tiempo.
- Botón: Volver a Temporu (/)

## Nota de integración
En el repositorio, CSS e imágenes conservan sus nombres y se sirven en `/assets/salud-proximamente/` para funcionar en `/salud` y `/salud/` sin interferir con el router de reservas. Los dos enlaces del paquete apuntan a `/`; no había enlaces vacíos ni Ayuda. Se mantiene el noindex de la página provisional.
