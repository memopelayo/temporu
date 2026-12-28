# Fase 3 — integración selectiva Solo/Team, candidata (no desplegar aún)

Base main: 3442ab946b0d8db7238fde780f155bb9b8563c35. PRO QA sigue en su rama propia. No copiar ni mezclar la rama PRO completa.

Incluye las pantallas compartidas de reserva interna (dueño y administrador), Sin cita, enlace público, búsqueda de clientes, validación reactiva, prevención de doble pulsación, comprobante, estado real de confirmación y recuperación ante respuesta de guardado incierta. Se usa la Edge Function de confirmación ya existente en producción con código de la cita, sin cambiar OTP ni secretos. El listado general del administrador conserva su proyección sin datos privados; el comprobante y contacto se consultan individualmente con tres permisos de agenda/clientes.

## Antes de liberar

- Esperar la revisión manual de PRO por Memo (Safari, roles, reserva pública e interna, entrega de correo).
- Ensayar las tres migraciones en una base aislada con esquema de Solo/Team: contacto obligatorio, allowlist de guardado atómico y RPCs de búsqueda/comprobante. El RPC atómico se obtuvo de Producción en lectura y solo se agregó client_email.
- Planificar publicación coordinada: los RPC nuevos deben existir antes de activar las pantallas nuevas; no activar el trigger de contacto obligatorio mientras clientes con JS antiguo puedan intentar reservar sin correo. La migración de contacto contiene tanto funciones como trigger, por lo que su ejecución debe separarse en la revisión de despliegue (no ejecutar ahora).
- Verificar un flujo real de cada plan y de administrador Team, incluido caso histórico sin correo, Sin cita y confirmación por el proveedor.
- Integrar aparte el outbox de cambios/cancelaciones y gestión de ausencias, eliminando dependencias multisucursal de PRO para Solo/Team. No se han incorporado esas dependencias ni se ha habilitado envío nuevo de cambios/cancelaciones en esta candidata.
- No fusionar ni publicar sin aprobación. No tocar OTP, reset, respaldos ni dashboard PRO.
