# Integración de la portada general — QA

- La portada del ZIP vive en `/`; ocho WebP, SVG, CSS, JS y textos originales. `MAPA-IMAGENES.md` y CSV conservan la relación original.
- La página comercial previa vive en `/negocios/`. El router conserva `/negocios/<slug>` y `/negocios/<marca>/<sucursal>` como reservas. Los enlaces antiguos a Giros y Demo desde las páginas comerciales apuntan a la nueva ubicación.
- `/salud/` y `/terminos/` son páginas provisionales, no una oferta de Salud ni términos legales. Ayuda y privacidad reutilizan las páginas existentes; iniciar sesión va a `/app/`.
- Antes de publicar: revisar el contenido legal y la página de Salud, validar el Worker y el origen estático en QA, revisar los enlaces de reserva previos, y retirar `noindex, nofollow` exclusivamente de las páginas que se autoricen a publicar. Mantener QA desindexado y no indexar reservas ni páginas provisionales. No se modifica producción por este cambio.
