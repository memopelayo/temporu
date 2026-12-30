# Candidato de cierre comercial — QA, 29 diciembre 2026 (México)

## Estado
- Cierre de bloque 3: commit f7aa4d2e9ac0217c4e73d1abeb20e04c7679412a; QA deploy 52679946892 **success**, integración 52679946878 **success**. No aceptación visual master aún.
- Dueño, gerente general y administrador: conservar jerarquía aprobada, pantallas y permisos. Evidencia de sesiones reales previas en docs/pro/qa-live-ui-flows-20261227.md y QA visual simulada en qa-diseno-dashboard-20261227.md. No confundir con una nueva aceptación de este candidato. No reconstruir módulos.
- Selector público: tarjetas de sucursal con dirección, cambiar sucursal desde su portada, resolución por RPC de catálogo (no concatenar slugs), mensaje de reintento de fallo. No modificar reserva, cita, OTP, correo ni datos. Verificación actual de fecha local en pro_public_locations ya usa city_today().
- Comercial: se mantuvieron Solo $3,500 y Team $4,500. Pro: hasta 12 activos por local, varias sucursales, roles y comparativos; se elimina la oferta contradictoria ($5,500 web / $7,900 app) del candidato QA y se indica cotización. No se cambia precio público en producción. Guillermo debe definir tarifa Pro/capacidad y condiciones antes de vender. FAQs visibles y JSON-LD alineados con email obligatorio online y liga privada.
- Seguridad, copias y recuperación aplazadas por Guillermo hasta antes del primer cliente real, con autorización explícita. No activar respaldo/cron, no cambiar secretos ni reglas de acceso. No GO con datos reales sin estas puertas. Pagos/suscripción automatizados pospuestos. Reset masivo de pruebas queda activo hasta orden explícita; retirar del candidato final productivo antes del lanzamiento.

## Conciliación Solo/Team
- main actual 68705afaaa0a3293d4ab4e7184257bd1445cfc55: contiene reservas con contacto/feedback, campo correo, walk-in, actor-notificaciones y monitoreo de producción. QA ya contiene equivalentes y ajustes Pro, verificado en código y definiciones SQL de QA (fecha local y actor).
- QA-only: fuera de horario, ausencias con enlace directo, despacho de correo y panel maestro ampliado. No copiar funciones SQL con dependencias de temporu_pro a la base actual de producción. Portar en una migración específica o tras fundamentos Pro autorizados. No duplicar migraciones con el mismo propósito y distinta fecha.
- Rama revisión/solo-team-paridad-agenda (nombre Git exacto `revision/solo-team-paridad-agenda-20261229`): 2 commits adelante de main, 0 detrás al revisar; guard de carga y atenuación de citas pasadas. Candidata separada, no publicada. El historial divergente de main incluye monitoreo de producción/alerta por correo; no reemplazarlo por QA ni activarlo en QA en esta entrega.
- No merge indiscriminado. Al preparar publicación, reconciliar contra main vigente, respetar reglas contacto (online nombre/WhatsApp/email, manual nombre/WhatsApp, sin cita opcional), preservar funciones existentes y slot público sin excepción, y registrar secuencia de scripts específicos. No tocar main sin autorización.

## Puertas finales
- CI/dedicado QA del candidato; prueba visual de la versión real con sesiones de roles y master; reserva completa con selector, cambio, cancelación y correo QA autorizado. Las pruebas anteriores de JWT/MFA/operación y browser mock se reutilizan como evidencia, no como resultado de una prueba nueva.
- Confirmación final de condiciones de promoción, renovación y publicación; instrucciones de transferencia y downgrade siguen sin abrirse.
- Seguridad/respaldos cuando Guillermo indique; retirar reset masivo con autorización y realizar plan de publicación/reversión conforme ops/PRO-LAUNCH-RUNBOOK.md.
- No GO para clientes reales ni publicación; la rama de QA no autoriza producción.

## Actualización comercial
Guillermo propuso lanzamiento $7,900 MXN y regular $8,900 por año, dos sucursales incluidas. Candidata adicional: $2,500 lanzamiento y $3,000 regular por sede extra (máximo 5); confirmar cupo, duración y condiciones de renovación antes de publicar. Web /precios/, FAQ, inicio y etiqueta interna actualizados en QA; no se activa facturación ni se publica producción.

## Cierre operativo 30 diciembre
- Avance y matriz actualizada: [ADMIN-SOLO-TEAM-CLOSURE-20261230.md](ADMIN-SOLO-TEAM-CLOSURE-20261230.md). Retiro masivo en código candidato; verificar retiro de endpoint desplegado antes de GO. No se tocaron datos ni producción. Transferencia/reducción siguen bloqueadas hasta procedimiento autorizado. Pendientes vivos de conciliación SQL y aceptación explícitos en la matriz.

## Preparación comercial adicional
[Proceso de atención, cotización, alta y renovación](../COMMERCIAL-ONBOARDING.md). Copy QA alineado con la decisión de que los profesionales no necesitan cuenta; precio y capacidad no cambiaron. Duración/cupo de lanzamiento, precio de renovación, condiciones/facturación y seguridad/restore siguen pendientes de aprobación y validación. No publicación en producción.
