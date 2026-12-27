# QA Pro — Invitaciones, aceptación y revocación con sesiones reales

Fecha: 2026-12-27. Alcance: exclusivamente Temporu-Test y rama `desarrollo/pro`; candidato funcional `89bee2d1d7b0bb4330ae127bca723ee24eaa46f6`. No se cambió el esquema ni el código funcional durante esta ronda, ni se modificó producción.

## Evidencia
Se usaron cuatro usuarios sintéticos, confirmados administrativamente y autenticados mediante Supabase Auth con contraseña temporal aleatoria, una marca ficticia y dos sucursales (incluida la sede principal). No se enviaron correos. Las RPC se invocaron con el JWT de cada usuario, no con el rol de servicio. Se verificaron dos lotes HTTP de QA, ambos exitosos:

| Lote | Comprobaciones |
| --- | --- |
| Aceptación y revocación (18) | Dueño con dos sucursales; creación de dos invitaciones; finanzas prohibidas en invitación; plaza reservada no duplicable; cuenta ajena no enumera, acepta ni revoca; gerente no tiene acceso antes de aceptar, acepta, ve dos sucursales y aceptación idempotente; administrador sin acceso antes de aceptar, acepta y ve solo su sucursal; otorgamiento financiero sin AAL2 rechazado; invitación revocada no aceptable; invitación pendiente visible a destinatario; asignación revocada no puede resucitar mediante invitación aceptada. |
| Vencimiento (5) | Dueño conserva dos sucursales; invitación vencida aparece como vencida para el dueño, no aparece al destinatario, no se puede aceptar y su plaza se puede reutilizar. |

Total: 23 comprobaciones, incluida una repetición deliberada del alcance del dueño entre lotes. Para el vencimiento se adelantó exclusivamente la fecha de expiración de la invitación sintética; no se esperó a que transcurriera su duración natural.

## Aislamiento y cierre
Las sesiones se cerraron; cero sesiones de fixture antes de limpieza. Se retiraron 4 usuarios, 2 negocios/sucursales, 5 invitaciones y 1 asignación restante; los controles de vinculación exclusiva al fixture precedieron la limpieza. Conteo final: 3 negocios, 16 citas, 1 usuario Auth, 1 master, 3 alias, 0 marcas/sucursales/asignaciones/invitaciones Pro. Coincide con línea base preexistente. El comprobador temporal `qa-pro-invite-smoke` quedó en versión 2 con JWT obligatorio y respuesta fija 404; no debe utilizarse como una API de producto. No persistir contraseñas, llaves, tokens ni identificadores de invitación.

## Pendiente
- Verificación positiva de finanzas con TOTP real y sesión AAL2 reciente; ya existe cobertura SQL de sesiones simuladas y rechazo real AAL1.
- Entrega y recepción reales de correo, OTP y recuperación: permanecen pausadas. La prueba confirmó el flujo de invitación del backend, no la recepción de correo.
- Inspección visual y navegación real de dashboards de dueño/gerente/administrador en escritorio y móvil con estados cargado/vacío/error, invitación y accesibilidad. Los tests de browser mock no sustituyen esto.
- Revisión final antes de publicación; no publicar Pro a producción sin autorización.
