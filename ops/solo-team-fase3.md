# Fase 3 — integración selectiva Solo/Team, candidata (no desplegar aún)

Base main: 3442ab946b0d8db7238fde780f155bb9b8563c35. PRO QA sigue en su rama propia. No copiar ni mezclar la rama PRO completa.

Incluye las pantallas compartidas de reserva interna (dueño y administrador), Sin cita, enlace público, búsqueda de clientes, validación reactiva, prevención de doble pulsación, comprobante, estado real de confirmación y recuperación ante respuesta de guardado incierta. Se usa la Edge Function de confirmación ya existente en producción con código de la cita, sin cambiar OTP ni secretos. El listado general del administrador conserva su proyección sin datos privados; el comprobante y contacto se consultan individualmente con tres permisos de agenda/clientes.

## Antes de liberar

- Esperar la revisión manual de PRO por Memo (Safari, roles, reserva pública e interna, entrega de correo).
- Ensayar las tres migraciones en una base aislada con esquema de Solo/Team: contacto obligatorio, allowlist de guardado atómico y RPCs de búsqueda/comprobante. El RPC atómico se obtuvo de Producción en lectura y solo se agregó client_email.
- Planificar publicación coordinada: los RPC nuevos deben existir antes de activar las pantallas nuevas; no activar el trigger de contacto obligatorio mientras clientes con JS antiguo puedan intentar reservar sin correo. La migración de contacto contiene tanto funciones como trigger, por lo que su ejecución debe separarse en la revisión de despliegue (no ejecutar ahora).
- Verificar un flujo real de cada plan y de administrador Team, incluido caso histórico sin correo, Sin cita y confirmación por el proveedor.
- La candidata ahora incluye gestión de ausencias y outbox de cambios/cancelaciones. No se han desplegado ni habilitado. Las cuatro migraciones de ausencia se adaptaron a Solo/Team sin exigir el esquema multisucursal PRO; reconciliar sus versiones con QA antes de una futura fusión de PRO.
- Ensayar esas cuatro migraciones en una base aislada; verificar permisos de dueño y administrador, alcance Solo/Team, revalidación simultánea de un mismo horario y estados por canal.
- Publicar Edge Function appointment-updates y probar con destinatarios de prueba autorizados. Requiere APPOINTMENT_UPDATES_ENABLED=true además del permiso de envío CITA_EMAIL_ENABLED y credenciales existentes. Revisar ops/appointment-updates-dispatch.sql antes de cualquier ejecución; necesita secreto Vault y Edge coincidentes, y crea únicamente el cron dedicado. Los estados de entrega incierta no se reenvían automáticamente.
- Verificar correo real de propuesta, aceptación, cambio y cancelación, mensaje WhatsApp manual y registro de respuesta del cliente, sin tocar los datos de QA PRO. No considerar comprobada la entrega por pruebas simuladas.
- No fusionar ni publicar sin aprobación. No tocar OTP, reset, respaldos ni dashboard PRO.

## Reanudación — 29 dic 2026

- Preservar el hotfix público de main `defa44789b8ab06d909971396093c03dc06f01cd`, incluyendo validación reactiva y al confirmar, estados del botón y CSS específico.
- Contacto en nueva cita manual: nombre y WhatsApp de 10 dígitos obligatorios; correo opcional, válido si se informa. En reserva pública los tres son obligatorios. En Sin cita los tres son opcionales y se validan cuando se informan.
- El correo es opcional también en el RPC de administración y trigger de la candidata; la validación de correo obligatorio se limita a reservas web. Las citas históricas sin contacto no deben bloquear cambios no relacionados.
- El buscador y comprobante de administrador utilizan RPCs restringidos por permisos; Solo y dueño Team usan su flujo local. La campana y recarga se conservan.
- Pendiente ejecutar migraciones coordinadas en una base aislada, verificar visualmente los roles en Safari y recibir un correo real de prueba. No activar por separado frontend/RPCs incompatibles ni publicar sin aprobación.
