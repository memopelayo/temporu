# V55 / Bloque 1 — contraseña inicial del cliente, allowlist QA y plantillas
Fecha 2026-12-25. Rama de trabajo hacia `desarrollo/team-test`. No cambia `main`, DNS ni producción.

## Alta
- El master solo anota el correo del cliente. Ya no pide ni ve la contraseña.
- `alta-cliente` crea la cuenta con una contraseña aleatoria de servidor, marca `temporu_password_pending` y manda el correo de confirmación nativo.
- El cliente abre el enlace en su teléfono (`/alta/confirmacion.html`), confirma y crea su contraseña. Si cierra antes, el reenvío manda el enlace de `/alta/recuperar.html`.
- Cuentas ya confirmadas no se reinician. No se migran contraseñas existentes.
- El estado se comprueba en el servidor. El alta del master sigue el polling de siempre y solo avanza cuando el correo está confirmado y la contraseña pendiente ya quedó creada.
- La sesión del cliente usa un cliente Auth aislado, igual que la recuperación V54.

## Correo transaccional QA
- `deliveryEnabled` sigue en `false` para QA. Un proyecto desconocido sigue cerrado.
- Secreto nuevo de Edge Functions: `QA_EMAIL_ALLOWLIST` (correos exactos separados por coma, sin distinguir mayúsculas).
- Con `RESUMEN_EMAIL_ENABLED=true` o `CITA_EMAIL_ENABLED=true` y las llaves Brevo, QA solo puede enviar a esos destinatarios.

## Auth QA (pasos humanos, no se cambian desde el repo)
- Site URL: `https://temporu-booking-router-test.memopelayo.workers.dev`
- Redirects exactos: `/alta/confirmacion.html` y `/alta/recuperar.html`
- Plantilla Reset password: `supabase/templates/recuperacion.html` si el plan lo permite. Si no, el enlace nativo implícito sigue funcionando en `/alta/recuperar.html`.
- Hay que volver a desplegar las Edge Functions `alta-cliente`, `alta-resumen` y `cita-confirmacion` en QA. El workflow de este bloque publica el Worker estático.

## Fuera de este bloque
No se activan envíos generales, no se toca producción y no se envían contraseñas por correo.
