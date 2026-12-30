# Inventario vivo y secuencia de conciliación — Temporu, 30 dic 2026 (México)
 
**Estado: revisión técnica de solo lectura. NO GO comercial ni autorización de producción.**

## Evidencia y alcance
- main: e5f2d7bca7835a84e6e228c5464484c3249d3906; candidato QA: b02b06427671d0651a0165b54ae47843bf27ec27. GitHub Actions integración 52812719236 y despliegue QA 52812719307: success. 33 comprobaciones locales del cierre anterior: PASS.
- Comparación de metadatos de catálogo PostgreSQL, historial de migraciones y Edge Functions en Temporu y Temporu-Test. Sin lectura de filas de clientes, sin modificaciones SQL, sin cambios de producción. No se compararon todavía todas las definiciones completas, políticas, grants, índices ni constraints; algunos hashes distintos pueden obedecer a formato. Una consulta ampliada de definiciones productivas no concluyó; no se le atribuye PASS.
- Se desplegó exclusivamente en Temporu-Test el endpoint heredado master-reset-pruebas v3, verify_jwt=true. Se comprobó el código publicado con la API de administración: POST solo responde 410, sin cliente de Supabase, ni acceso a base de datos, ni absolutamente ninguna eliminación. No se invocó el endpoint con credenciales de usuario. Producción sigue en v1; retirar explícitamente al aprobar su publicación. El mecanismo individual de prueba no cambió.

## Inventario medido
| Métrica | Producción | QA |
|---|---:|---:|
| Migraciones registradas | 30 | 64 |
| Tablas en public y esquemas temporu* | 27 | 54 |
| Funciones del subconjunto de catálogo de negocio/monitor consultado | 149 | 256 |
| Edge Functions desplegadas (incluye fixtures) | 9 | 18 |

- 24 nombres de migración comunes, 6 exclusivos de producción, 40 exclusivos de QA por nombre; no significa que el contenido de las comunes sea idéntico.
- 145 firmas de función comunes: 128 hashes de definición idénticos y 17 distintos; 4 firmas de producción no encontradas en QA y 111 solo QA, dentro del subconjunto consultado.
- En las tablas públicas consultadas, todas declaraban RLS habilitada en ambos proyectos. No es una auditoría de cobertura ni de aislamiento.
- Tabla solo producción: temporu_monitor_private.alert_delivery. QA agrega 28 tablas respecto a producción. No quitar alert_delivery para igualar entornos.
- Columnas adicionales en QA: public.alta_clientes.otp_send_after (revisar política OTP), public.staff.weekly_hours (horario profesional), temporu_monitor_private.monitor_incidents (review_state, review_severity, http_status, error_class, device_os, release_sha, diagnosis, recommendation), temporu_team_private.agenda_notifications (outside_hours, recipient_user_id).
- Firmas comunes con hashes distintos (revisión funcional requerida): public.agenda_notifications_ack, public.agenda_notifications_feed, public.installer_remove_business, public.installer_set_plan, public.public_book, public.public_reschedule, public.public_snapshot, temporu_team_private.accept_invite, admin_agenda, admin_book_contact, admin_staff, agenda_notifications_ack, agenda_notifications_feed, can_read_agenda_notifications, capture_agenda_notification, has_permission, require_booking_contact.
- 4 firmas exclusivas de producción: public.monitor_alert_claim, public.monitor_alert_finish y sus dos implementaciones privadas. Preservar alertas de producción, adaptar v2 contra ellas y probar que no se pierdan ni dupliquen envíos.

## Exclusivos de producción: conservar
- fix_public_snapshot_whatsapp
- bloque_correcciones
- booking_security_and_pro_prelaunch_gate_v1
- walkin_contact_trigger_local_date_fix
- agenda_notifications_actor_scope_v1
- technical_monitoring_alert_delivery_v1

No revertir ni repetir estas migraciones solo para igualar nombres/fechas. No eliminar el guard comercial Pro hasta que el camino de activación esté autorizado y probado. Conservar código y jobs propios de producción.

## Secuencia de preparación (grupos de dependencias, no lista SQL lista para ejecutar)
1. **Congelar e inventariar:** respaldo/restauración demostrada en destino separado, capturar versión main, esquema completo, índices/constraints, grants/RLS/cron administrativos y Edge Functions. No exportar datos de clientes al repo. Verificar que el candidato de código y la base corresponden a la misma versión. Ensayar en un clon aislado de producción autorizado; no usar el proyecto real ni sobrescribir QA.
2. **Fundamentos Pro** (traducir las candidatas vigentes sobre schema producción, no repetir versiones QA): pro_foundation_v1, pro_locations_v1, pro_dashboard_v1, pro_operations_security_v1, pro_catalog_and_legacy_guard_v1, pro_legacy_membership_guard_v1, pro_invites_mfa_v1, pro_commercial_v1, pro_grok_integrated_qa_v1, pro_expiry_mexico_v1, pro_detailed_analytics_and_alerts, pro_personal_alert_preferences. La integración Grok registrada en QA debe descomponerse usando SQL versionado y comparado, no reutilizar su copia completa. Mantener plan Pro cerrado al público. Permisos/roles/alcance por sucursal/finanzas y vencimiento de marca son dependencias.
3. **Contacto, agenda y permisos compartidos**: conciliar pro_booking_recovery_v1 y pro_contact_invoker_fix_v1 con los parches ya productivos. Preservar guard de reserva pública, validaciones para distintos orígenes, fecha CDMX y protección de WhatsApp. Mantener atomicidad/concurrencia de guardado y no duplicar historial de migración. Integrar pro_notification_feed_v1 y pro_agenda_notifications_actor_scope_v1 sin perder atribución de actor ni lectores existentes. Revisar 14 días y professional_weekly_hours_vacations_14_days_qa. Incluir roles/horario excepcional internal_outside_hours_booking_qa e internal_outside_hours_notes_qa respetando exclusividad de gestión interna.
4. **Ausencias y notificaciones**: consolidar absence_management_v1, absence_delivery_and_scope_v1, pro_absence_notifications_v1, absence_local_response_notices_v1, absence_channel_status_v1, absence_ux_reconciliation_v1, absence_return_auto_resolution, absence_elapsed_archive_v1, absence_compact_flow_v2_qa, absence_direct_rebooking_qa, absence_admin_archive_elapsed_qa. El contrato final es enlace directo de reprogramación, sin reintroducir propuestas eliminadas. Revisar outbox y appointment-updates para producción; no copiar absence_mail_dispatch_qa ni su cron/configuración. Evitar doble correo por cambio o cancelación; no activar programación hasta contar con destinatario y parámetros productivos aprobados.
5. **Admin**: installer_work_queue_qa, operator_panel_safety_audit_qa, master_messages_payments_qa, master_panel_variable_fix_qa, master_commercial_goal_renewals_qa, master_detail_schedule_qa. Revisión de scope de master y auditoría antes de publicar. Pagos manuales/anualidad y mensajes internos, sin pasarela. Transferencia de titular/downgrade siguen bloqueados. Retirar la Edge Function antigua en producción con la revisión explícita; validar versión desplegada.
6. **Monitoreo**: technical_monitoring_diagnostics_v2 y technical_monitoring_incident_notes_v2 se adaptan de forma aditiva conservando alert_delivery y las 4 funciones de alerta de producción. Verificar compatibilidad de claim/finish, clasificación y exportación sin PII. No activar job duplicado.
7. **Edge/configuración**: usar versiones productivas de OTP, correo, redirects y media como punto de partida; adaptar cambios indispensables de Pro. No promover pro_qa_otp_cooldown automáticamente; decidir cooldown OTP de producción por separado. No publicar qa-pro-finance-smoke, qa-pro-ui-fixture, qa-pro-role-smoke, temporu-media-qa-smoke, qa-auth-otp-smoke, qa-pro-demo-bootstrap, qa-pro-invite-smoke ni qa-pro-close1-fixture. Revisar pro-invite-delivery, appointment-updates y operator-system como candidatas nuevas. Preservar monitor-alerts y business-media-maintenance de producción. Los secretos y destinos QA no se copian.
8. **Ensayo y release**: elaborar nuevas migraciones incrementales idempotentes o con precondiciones explícitas desde el esquema productivo congelado; no editar los históricos registrados. Probar orden, guardas, rollback viable, ACL, RLS, datos de fixture, reserva real QA, OTP/correo autorizado, retiro del reset y preservación Solo/Team. Activar solo tras aprobación de Guillermo y gates del runbook.

## Puertas
- No se crearon ni aplicaron migraciones productivas en esta entrega. El orden anterior es de preparación; no ejecutar como una receta automática: algunos archivos contienen dependencias cruzadas y cron QA.
- Pendiente: SQL consolidado y ensayo sobre destino separado con base productiva sanitizada o fixture equivalente; recuperación verificada R2/Drive y Auth/Storage, revisión de permisos y aceptación final.
- Una vez autorizado el bloque de seguridad, usar ops/PRO-LAUNCH-RUNBOOK.md y ops/qa/pro_release_gate.py. Las pruebas ya cerradas se reutilizan como evidencia vinculada al commit, no se repiten sin motivo.
