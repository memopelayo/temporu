# Bloques 6 y 7 — Candidato de revisión, no producción

## Estado
- 16 rutas (dos catálogos y catorce herramientas), con diseño A+ y recursos bajo /assets/herramientas. Noindex por defecto. Sin formulario de maqueta en estas rutas: se usa un formulario real con modo fail-closed, la captación solo funciona si se configura.
- La vista privada de ChatGPT Sites es una demostración separada, no envía datos.
- Supabase Temporu-Test: la migración candidata commercial_leads_followup_v2 fue aplicada y probada con transacción revertida. La función lead-capture se desplegó en QA; captura/envíos requieren flags y secretos. No hubo correo real.
- SQL de la segunda migración está en supabase/candidates/commercial_leads_followup_v2.sql; reconciliar historial y convertirla a migración de producción solo tras aprobación. No ejecutar dos veces.
- Cloudflare: las rutas permitidas de herramientas preceden a las reservaciones; index.html se redirige a la ruta canónica. Las otras rutas permanecen intactas. Antes de publicar comprobar que ningún negocio/brand real utiliza el slug herramientas y reservarlo en la validación de altas.
- Leads muestra estado de confirmación de la solicitud. El correo transaccional se reclama una sola vez, incluye texto distinto por división y no activa campañas.

## Configuración de QA (no compartir secretos)
1. En Cloudflare Turnstile crear/usar un widget limitado al hostname QA. En Supabase QA configurar LEAD_ALLOWED_ORIGINS (orígenes exactos, separados por coma), LEAD_TURNSTILE_SECRET, LEAD_TURNSTILE_SITE_KEY, LEAD_RATE_SECRET (aleatorio fuerte), LEAD_CAPTURE_ENABLED=true. Configurar assets/herramientas/js/lead-config.js con endpoint HTTPS del proyecto QA terminado en /functions/v1/lead-capture. Nunca apuntar producción a QA.
2. LEAD_EMAIL_ENABLED=false al principio. Probar una solicitud consentida a un correo de prueba y que no haya duplicado. Después configurar LEAD_SENDER_EMAIL y LEAD_REPLY_TO con remitente/destino validados y aprovechar BREVO_API_KEY existente; habilitar LEAD_EMAIL_ENABLED=true para una sola prueba controlada. El usuario debe poder responder para cancelar el contacto; no usar listas de marketing.
3. Verificar que el lead y el giro aparezcan en la división correcta; confirmar que el estado de correo coincide con Brevo; si uncertain/failed/claimed queda atascado, revisar manualmente antes de reenviar.
4. Validar avisos e información de privacidad respecto a solicitudes comerciales. Verificar el flujo móvil y escritorio en el QA real después de desplegar la rama aprobada. No tocar datos de pacientes, ni capturar resultados de herramientas.

## Activación de producción
Tras aprobación y prueba: configurar secretos propios de producción y activar función/migraciones en su orden. Configurar lead-config.js con endpoint de producción. Publicar primero con noindex; verificar en temporu.com las 16 páginas, los assets y el formulario real; entonces remover noindex de las herramientas únicamente y fusionar el sitemap con el candidato ops/qa/sitemap-herramientas-merge-propuesto.xml (releer sitemap actual antes de reemplazar). Mantener noindex de Admin/agenda/QA. Enviar sitemap a Search Console. No prometer tráfico ni rankings.
