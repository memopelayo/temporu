# Cierre operativo y conciliación Solo / Team / Pro — 30 dic 2026 (México)

## Base y alcance
- main productivo revisado: `e5f2d7bca7835a84e6e228c5464484c3249d3906`; QA de partida: `21adf161da22957bd2cd1088f29af7436dfaf207`; ancestro: `3442ab946b0d8db7238fde780f155bb9b8563c35`.
- Divergencia: Pro +150 commits, main +11. 51 rutas cambiadas en main desde el ancestro, listadas abajo. No merge indiscriminado ni cambio sobre main, Supabase, secretos, correo, usuarios o datos en esta entrega.
- La UI pública de QA conserva mejoras Pro y recibe dos diferencias concretas de main: revalidación por evento change (autofill/edición) y el mismo control de contacto al enviar, no solo al habilitar el botón. Se conserva el control de concurrencia y el despacho QA existente; no se activa el worker de producción.
- Se incorporan pruebas de feedback público y persistencia de email sin tocar la marca de envío; se ejecutan también en la integración aislada.

## Operación Admin — cierre funcional de interfaz
- Se retira el borrado masivo del navegador y su adaptador remoto ya no llama al endpoint. El código de Edge Function legacy se reemplaza por respuesta 410 no destructiva, incluso para master; se conserva el helper histórico únicamente para sus pruebas de regresión. La eliminación individual marcada de pruebas no cambia.
- **Puerta de publicación:** desplegar/verificar el endpoint retirado en cada entorno autorizado antes de publicar el frontend de producción; quitar el permiso de invocación de cualquier operación legacy equivalente si existe. El repo no cambia una función Edge ya desplegada; jamás probar con la palabra de confirmación en una versión vieja.
- Confirmación explícita con correo y nombre de negocio para suspender/reactivar administrador Team o retirar asignaciones Pro. Si cambió el negocio, el usuario/rol o la acción no coincide, no se envía el formulario. El dueño no es objetivo de estas acciones. Recuperación por correo únicamente para usuarios listados en la ficha actual; no cambia contraseña directamente ni restaura permisos.
- Revocar Pro elimina las asignaciones del usuario de la marca; el dueño vuelve a asignarlas. Team desactiva/reactiva su membresía administrativa. No afirmar cierre global de sesión ni revocación de otros negocios. Validación manual de estos efectos todavía pendiente.
- Política de v1 recomendada: transferencia de propiedad y reducción de capacidad/downgrade no disponibles en autoservicio ni por cambio directo de plan. Mantener bloqueo. Registrar solicitud de soporte, verificar titular y alcance, planificar snapshot/impacto y obtener aprobación antes de implementar la operación. Los usuarios conservan sus datos; no borrar ni improvisar reasignaciones. Procedimiento completo propuesto en ops/PRO-LAUNCH-RUNBOOK.md, pendiente de decisión comercial y de implementación; no se ofrece como funcionalidad.

## Conciliación de publicación
| Área | Decisión para el candidato |
|---|---|
| Reserva pública | Feedback de main integrado donde faltaba. No cambiar rutas, selector, fecha local ni guard de slot. Online nombre/teléfono/email; manual nombre/teléfono y email opcional; sin cita contacto opcional. Verificar integrado con citas reales QA sintéticas antes de publicar. |
| CSS validación | main agrega hoja aislada; QA ya incluye reglas equivalentes en styles.css para botón y error. No duplicar hoja ni perder estilos del flujo interno. |
| Agenda y notificaciones | Preservar guard concurrente, atribución del actor, distinción ausencia/alerta, email, horarios y cambios Pro. No reemplazar los módulos con las versiones main. La comparación de fuente no prueba equivalencia de RPC en producción. |
| Correo de cambio/cancelación | Main conserva contrato de RPC anterior y entrega de producción; QA usa mecanismo separado y depende de su configuración. Verificar ausencia de doble envío y recuperación. No copiar secrets/cron de QA. |
| Monitoreo | Mantener workflow production-availability y función monitor-alerts presentes solo en main; reconciliar contratos, tablas y alertas con v2 sin duplicar eventos o jobs. No activar el envío en QA ni ejecutar migraciones main-only en QA. |
| SQL | 20261228141509 comparte versión con contenido diferente; no volver a ejecutar archivo histórico ni reemplazar registros. QA tiene correcciones posteriores de contacto/invoker. 20261228170000 difiere solo en comentarios/formato; 20261228180000 idéntica. Migraciones de actor/monitoreo tienen fechas distintas; alinear por función/definición vigente, no por nombres. Requiere secuencia nueva, inventario de producción y ensayo aislado después del bloque de seguridad. |
| Comercial | Páginas principales de venta revisadas coinciden entre las ramas en este punto; verificar condiciones finales antes de venta Pro. |
| Publicación | Mantener main como base productiva y portar únicamente del candidato aprobado mediante plan de cambios revisado. No autoriza publicación ni quitar guard Pro de producción. |

## Pruebas y puertas
- Local: 33 verificaciones de reset legado/retirada, validación pública, guardado concurrente y confirmación de accesos: PASS. Se agregan al workflow. Los fixtures no usan datos reales.
- Pendiente: estado del CI del commit que introduce este documento; aceptación real QA de fichas/accesos, emails y menú de roles; prueba con contactos sintéticos autorizados y reconciliación efectiva de migraciones. No repetir la batería histórica manual.
- Checklist para Guillermo (cuando tenga tiempo, no antes): (1) abrir Ajustes de Admin y comprobar que no existe borrado masivo; (2) ficha de negocio de prueba, comprobar confirmación exacta de desactivar/reactivar y retirar Pro sin tocar cuentas reales; (3) desde liga pública sintética probar correo/teléfono inválidos y luego válidos, confirmar cambio/cancelación solo con buzón QA autorizado. No es necesario que haga estas pruebas ahora.
- Todavía **NO GO** comercial hasta seguridad/restauración, secuencia de producción y aceptación final.

## Inventario de cambios de main (comparación de contenido con QA de partida)
| Ruta | Estado de partida |
|---|---|
| `.github/workflows/production-availability.yml` | Solo main (revisar intención) |
| `alta/confirmacion.html` | Diferente (reconciliar, no sobrescribir) |
| `alta/index.html` | Diferente (reconciliar, no sobrescribir) |
| `alta/recuperar.html` | Diferente (reconciliar, no sobrescribir) |
| `app/admin/index.html` | Diferente (reconciliar, no sobrescribir) |
| `app/booking-validation.css` | Solo main (revisar intención) |
| `app/cita.html` | Diferente (reconciliar, no sobrescribir) |
| `app/index.html` | Diferente (reconciliar, no sobrescribir) |
| `app/js/agenda-notifications.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/booking-feedback.js` | Idéntica |
| `app/js/data/index.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/data/map.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/data/supabase.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/data/sync.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/monitor-dashboard.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/monitor.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/occupancy.js` | Idéntica |
| `app/js/owner.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/public.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/team/agenda-editor.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/team/availability-panel.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/team/connection.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/team/finance-panel.js` | Diferente (reconciliar, no sobrescribir) |
| `app/js/team/panel.js` | Diferente (reconciliar, no sobrescribir) |
| `app/ops/index.html` | Diferente (reconciliar, no sobrescribir) |
| `app/reservar.html` | Diferente (reconciliar, no sobrescribir) |
| `app/styles.css` | Diferente (reconciliar, no sobrescribir) |
| `cita.html` | Diferente (reconciliar, no sobrescribir) |
| `index.html` | Idéntica |
| `ops/monitoring.md` | Diferente (reconciliar, no sobrescribir) |
| `precios/index.html` | Idéntica |
| `preguntas/index.html` | Idéntica |
| `que-incluye/index.html` | Idéntica |
| `reservar.html` | Diferente (reconciliar, no sobrescribir) |
| `supabase/functions/monitor-alerts/index.ts` | Solo main (revisar intención) |
| `supabase/migrations/20261228141509_booking_contact_required_v1.sql` | Diferente (reconciliar, no sobrescribir) |
| `supabase/migrations/20261228170000_save_agenda_client_email.sql` | Diferente (reconciliar, no sobrescribir) |
| `supabase/migrations/20261228180000_team_booking_experience.sql` | Idéntica |
| `supabase/migrations/20261229064358_walkin_contact_trigger_local_date_fix.sql` | Solo main (revisar intención) |
| `supabase/migrations/20261229065017_agenda_notifications_actor_scope_v1.sql` | Solo main (revisar intención) |
| `supabase/migrations/20261229160755_technical_monitoring_v1.sql` | Solo main (revisar intención) |
| `supabase/migrations/20261229161627_technical_monitoring_alert_delivery_v1.sql` | Solo main (revisar intención) |
| `supabase/migrations/20261229165646_technical_monitoring_manual_reports_v1.sql` | Solo main (revisar intención) |
| `tests/adapter-integration.test.mjs` | Diferente (reconciliar, no sobrescribir) |
| `tests/agenda-notifications.test.mjs` | Diferente (reconciliar, no sobrescribir) |
| `tests/booking-feedback.test.mjs` | Diferente (reconciliar, no sobrescribir) |
| `tests/monitor-report.test.mjs` | Idéntica |
| `tests/monitor.test.mjs` | Idéntica |
| `tests/public-contact-validation.test.mjs` | Solo main (revisar intención) |
| `tests/save-sync.test.mjs` | Diferente (reconciliar, no sobrescribir) |
| `tests/team-agenda-editor.test.mjs` | Diferente (reconciliar, no sobrescribir) |

## Seguimiento — inventario vivo y retiro del endpoint
- GitHub Actions integración 52812719236 y despliegue QA 52812719307: success. En Temporu-Test se desplegó v3 de master-reset-pruebas con verify_jwt=true y respuesta no destructiva 410; código desplegado verificado por la API administrativa. Producción conserva su versión previa: retiro pendiente con el release autorizado.
- [Inventario vivo de migraciones y secuencia de conciliación](PRODUCTION-SCHEMA-RECONCILIATION-20261230.md): diferencias efectivas de tablas, funciones, migraciones y Edge Functions, orden propuesto, exclusiones QA y puertas de ensayo. No se aplicó SQL ni se tocó producción. El inventario no reemplaza el ensayo de migraciones ni la aceptación funcional.
