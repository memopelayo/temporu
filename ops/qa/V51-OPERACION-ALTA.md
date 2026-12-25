# V51 — operación de altas y correo sin transformaciones manuales

Alcance: rama desarrollo/team-test y QA rtvtfhdwfemyjfqjpnrm. No hay cambio comercial ni de producción.

- Configuración central por identidad exacta del proyecto Supabase. QA no puede enviar correos transaccionales Brevo/Resend ni activar ligas limpias por un secreto colocado accidentalmente. Proyectos desconocidos fallan cerrados. Producción conserva el comportamiento previo, incluido CTA legacy por defecto y el interruptor de cada correo, sin desplegarla.
- Se elimina la transformación manual de código del despliegue V49. Los tres entrypoints importan el mismo módulo y las plantillas reciben origen de servidor. Un error de proveedor al enviar el resumen no rompe el alta.
- Confirmación Auth en QA apunta a /alta/confirmacion.html; página aislada sin SDK, sin persistir tokens ni cambiar sesión del master. No afirma que la confirmación haya ocurrido: el alta espera la comprobación del servidor. Redirección de producción permanece sin cambiar. El correo de Auth es independiente de Brevo/Resend transaccional y aún requiere probar.
- La pantalla de confirmación se incluye automáticamente en el build QA (directorio alta). CI verifica la configuración y despliega solo el Worker QA. Pruebas locales: cuatro casos runtime/plantilla y ambos scripts de validación de correo, todos aprobados.
- Reproducir las funciones sin transformaciones: cada index.ts y sus imports relativos, incluyendo temporu-runtime.mjs; JWT requerido en alta-cliente y alta-resumen; cita-confirmacion conserva verify_jwt=false. La función de confirmación de citas no es un remitente abierto: consulta el código y destinatario guardados.

## Próximo paso humano (iPhone, dentro del proyecto QA; no crear credenciales nuevas de Cloudflare)
1. Supabase > Authentication > URL Configuration: Site URL https://temporu-booking-router-test.memopelayo.workers.dev y Redirect URL exacta https://temporu-booking-router-test.memopelayo.workers.dev/alta/confirmacion.html. No cambiar producción. No usar comodines. La configuración aún no está verificada.
2. Authentication > Users: crear una cuenta de pruebas propia y confirmada con contraseña privada; avisar únicamente el correo para inscribirla en platform_masters QA. No enviar contraseña.
3. Abrir https://temporu-booking-router-test.memopelayo.workers.dev/alta/ desde Safari, desbloquear con el acceso QA ya creado y luego iniciar sesión master. Dar de alta un negocio ficticio. Confirmación de Auth: solo probar con destinatario autorizado; el SMTP por defecto puede limitar destinatarios a miembros de la organización de Supabase. Si no llega, configurar proveedor verificado, no desactivar validación de correo de clientes reales.
4. Verificar dueño, reserva, cambio/cancelación, logo y foto R2 desde sesión real; después decidir activación de ligas limpias. Drive pendiente de computadora. La política comercial sigue siendo pago único en el código; cualquier suscripción/renovación se decide antes de implementar cobros.

Documentación consultada: https://supabase.com/docs/reference/javascript/auth-resend ; https://supabase.com/docs/guides/auth/redirect-urls ; https://supabase.com/docs/guides/auth/auth-smtp .
