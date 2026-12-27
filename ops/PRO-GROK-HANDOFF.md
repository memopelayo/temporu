# Temporu Negocios — entrega Pro a Grok
Fecha de corte: 26 de diciembre de 2026.
Repositorio: memopelayo/temporu. Trabajar exclusivamente en desarrollo/pro; partir de la cabeza actual, no del ZIP anterior ni sustituir main. Solo y Team en producción fueron lanzados y son funcionales según Guillermo. No sobrescribir sus cambios de diseño.

## Decisiones del producto
Solo: un profesional; Team: hasta cuatro y un local, permisos y estadísticas ya funcionales en producción. Pro v1: multisucursal, dos incluidas, máximo cinco, hasta doce profesionales activos por local; parámetros de desarrollo, precio de referencia $7,900 MXN/año pendiente de política final y tarifa de extra. Profesionales no tienen cuenta. Dueño superadmin, gerente general (1) con scope global y permisos explícitos, admin de sucursal (2 por local) solo su local. Finanzas no automáticas: autorización del dueño con TOTP real reciente. Los servicios, precios, horarios y datos de cada local son independientes; copia de catálogo inicial. Profesionales de local fijo. WhatsApp manual; no recordatorios automáticos. No Team AI. Rutas públicas /negocios/<marca> y /negocios/<marca>/<sucursal>; legacy /reservar.html?n=...&s=...; /salud reservado.

## Avance real
| Bloque | Estado | Entregables |
|---|---|---|
| 1–2 | implementados | esquema, roles, scope y modelo de Pro |
| 3 | implementado | creación de sucursal, capacidad y catálogo independiente, selector y enlaces |
| 4 | implementado | dashboards global/local, estadísticas y CSV sin PII |
| 5 | implementado | operaciones Team reutilizadas con scope, revocación y propagación de vigencia |
| 6 | implementado en QA | invitaciones, expiración, MFA, Edge de envío (deshabilitado) |
| 7 | integración automática aprobada | siete fixtures SQL, 71 Node, dos pruebas offline, GitHub Actions 52009213008 exitoso |
| 8 | candidato escrito | alta comercial controlada, upgrade, renovaciones y capacidad, UI y fixture; no aplicado ni probado en QA real |
| Salida | pendiente | QA real, Brevo, restauración real Pro, aceptación, merge y release |

## Dónde está todo
Leer primero ops/PRO-RELEASE.md (historial por bloque y evidencia). Candidatas SQL están en supabase/candidates/pro_*.sql y pruebas en supabase/tests/pro_*_qa.sql. Módulos de interfaz: app/js/team/pro-*.js; adaptador app/js/data/supabase.js, app/js/admin.js, app/js/owner.js; app/js/booking-routes.js y cloudflare/booking-router/src/pro-qa-entry.mjs. Inventario backup: ops/backup/pro_restore_inventory.sql; runner y pruebas en ops/backup. CI .github/workflows/pro-qa-integration.yml; despliegue explícito .github/workflows/pro-qa-deploy.yml.

## Paso siguiente (orden)
1. Revisar candidata comercial, especialmente concurrencia con Team invite/draft y estado de suspensión; confirmar en QA solo con fixtures sintéticas. La confirmación de la ejecución transaccional expiró: no consta aprobación ni aplicación. El objeto commercial_events no existía después del intento. Ejecutar el SQL candidato y la fixture dentro de una transacción ROLLBACK en QA (retirar el BEGIN inicial de la fixture cuando se concatene al SQL). No ejecutar deletes sobre datos reales; revisar prompts. Aplicar migración en QA únicamente tras pasar. Revisar ACL y advisors; repetir regresión legacy y navegación del alta. Probar consentimiento revocable, nuevos permisos sin herencia, master de otra cuenta rechazado, idempotencia, invitaciones pendientes/drafts y fecha, capacidad, reanudación.
2. Actualizar fixture de backup para incluir commercial_events; probar restauración real en destino aislado con Auth/Storage/archivos/R2/Drive. La prueba anterior solo restauró cinco tablas JSON en QA, sin dump real completo. No reabrir pruebas de respaldo de Solo/Team ya cerradas.
3. Crear Worker exclusivo temporu-pro-test y environment temporu-pro-qa restringido a desarrollo/pro. Token PRO_QA_DEPLOY_TOKEN limitado a ese Worker; variables CLOUDFLARE_ACCOUNT_ID y QA_SUPABASE_PUBLISHABLE_KEY. No reutilizar token de producción ni modificar temporu-qa, Worker temporu-booking-router-test o desarrollo/team-test. Proyecto QA rtvtfhdwfemyjfqjpnrm, producción akykvhposjgtfuferewp (no tocar). Disparar deploy solo después de aprobación y CI verde. El marcador ops/qa/PRO-DEPLOY-APPROVED aún no se creó. Ajustar redirect de Supabase al host exacto; PRO_QA_ORIGIN en Edge; Brevo con QA allowlist y flag de envío explícito. No correo real enviado todavía.
4. Validar iPhone y escritorio, registro de negocio y alta inicial, cambio Team→Pro, autorización del dueño, activación master, reserva pública de marca y local, gerente/admin, MFA, renovación, pausa/consulta, reportes y exportación, aislamiento de negocios, recuperación de contraseña, imágenes y revocación completa.
5. Resolver transferencia de dueño (hoy bloqueada), downgrade y procedimiento de migración si hay staff legacy o varios dueños. Definir tarifa extra y vigencia con Guillermo, luego marketing. No publicar todavía Pro como vendido/disponible. No tocar entorno productivo hasta aprobación final.

## Nota de implementación comercial
Los accesos de Team se retiran mediante consentimiento del dueño (vigente siete días y revocable) para permitir configurar las asignaciones nuevas en Pro. No se trasladan automáticamente permisos ni cuentas a gerente; no se envían mensajes ni se cobra nada. La renovación queda registrada como fecha y referencia administrativa, no es un sistema de pagos. Mantener los identificadores de negocio, reservas y catálogo; no borrar datos del cliente. El master no debe recibir datos financieros ni acceder a otra cuenta. El código comercial está en fase candidata; no confundir sintaxis JS con pruebas de integración. Revisar flujo de alta directa con plan pro y todas las rutas legacy, reautorización de permisos y backup del audit log antes de producción.

## Seguridad de publicación
No pegar claves, tokens de invitación ni secretos en GitHub, chat o ZIP. No habilitar envío de Brevo ni desplegar la rama automáticamente sin aprobación. Revisar el diff contra main actualizado de Grok y conciliar cambios del producto y diseño, no reemplazar archivos a ciegas. El código exacto está versionado en GitHub, no hay que copiarlo de este documento.

### Actualización siguiente
El CI de e3f7e0886a2d3454b2087451b5446ea1eff85d2e aprobó (52020224662). Se amplió la candidata comercial para cerrar alta Pro huérfana por las dos funciones legacy, y bloquear nueva invitación/draft Team en marcas Pro. Se añadió prueba browser de consentimiento y reintento, fixture de alta y revocación Team y restauración de la sexta tabla comercial. Revisar resultado de CI del commit más reciente. La ejecución SQL transaccional volvió a interrumpirse y no se confirmó aplicación en QA. No saltar el paso de validación; no desplegar ni fusionar.


## Cierre del bloque 8 — QA validado (26 dic 2026, hora México)
- CI [52028163788](https://github.com/memopelayo/temporu/actions/runs/52028163788), commit e9f2aecef0b21d9fb9c083feb5d3f2e18df2e861: success, 77 pruebas Node/navegador mock, build y runner offline. La primera ejecución 52027993176 falló únicamente por selector ambiguo del test; corregido.
- En proyecto QA rtvtfhdwfemyjfqjpnrm: candidata comercial y fixtures comercial/restauración de seis tablas pasaron juntas en transacción revertida. Después se aplicó `pro_commercial_v1`, registrada en Supabase como versión `20261227001006` (UTC). Se repitieron ambas fixtures en rollback; tabla instalada y cero filas de auditoría persistentes. Se ejecutaron nuevamente las seis fixtures foundation, locations, dashboard, operations, invites/MFA y regresión Solo/Team; sin errores, resultado final `solo_team_regression=ok`. Ocho fixtures SQL aprobadas. NO volver a aplicar la candidata en este proyecto. No aplicada en producción.
- Advisor de seguridad: RLS sin políticas en tabla privada commercial_events es intencional (sin acceso directo); alerta de SECURITY DEFINER autenticado en las tres RPC comerciales es esperable por diseño, pero requiere revisión de guardas y grants antes de producción. Las fixtures verifican autorización y ACL; no equivale a auditoría externa.
- Bloque 8 cerrado en QA técnico. Bloque 9: crear/configurar Worker Pro independiente, environment GitHub y secretos restringidos, habilitar correo de invitación únicamente para destinatarios QA autorizados, pruebas end-to-end reales, restauración integral aislada con datos de prueba y conciliación con main vigente de Grok. No autorizar marcador de deploy hasta revisar configuración. Pro todavía no vendible; no modificar Solo/Team públicos. Precio adicional y políticas finales pendientes.
