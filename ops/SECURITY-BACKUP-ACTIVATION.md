# Temporu — Preparación de seguridad y respaldos
**PREPARADO PARCIALMENTE / NO ACTIVADO / NO GO para datos reales.** 30 dic 2026, México.

## Decisión del propietario
Guillermo indicó preparar el bloque y no ejecutarlo hasta tener el primer cliente. Confirmar el compromiso comercial y solicitar autorización técnica **antes de crear el negocio real o almacenar datos de sus clientes**. No se activa por detección de un alta, pago, cron, meta comercial o botón. La ejecución de las puertas y el resultado satisfactorio son requisitos para recibir datos reales. No contratar servicios ni cambiar planes por esta preparación.

Mensaje para retomar: “Chat, ya tenemos el primer cliente. Activa el bloque de seguridad y respaldos de Temporu; comienza con un ensayo aislado y avísame de los costes o permisos que falten antes de publicar o modificar producción”. Dicha autorización habilita iniciar el trabajo técnico, no autoriza de forma implícita restaurar/borrar producción, rotar secretos, contratar servicios, conmutar tráfico o publicar Pro. Obtener aprobación específica cuando corresponda.

## Interfaz
- No añadir botón de activar, restaurar, borrar, rotar o conmutar en Admin. El navegador y sesión master no deben poseer llaves de backup. Operación técnica supervisada con runner privado, credenciales de alcance mínimo y revisión de evidencia.
- Futuro panel de **solo lectura**, después de la activación: fecha del último intento y último respaldo verificado por destino, último restore probado, antigüedad, indicador de error, "no configurado" o "desconocido". No mostrar verde por un intento iniciado o copia parcial. No exponer claves, rutas privadas, datos o logs sensibles. No se desarrolla ahora.
- Evidencia privada en el manifest del release, sin credenciales en repo ni chat; ops/qa/pro_release_gate.py solo verifica campos completos, no autentica ni autoriza.

## Puertas de activación (NO ejecutar ahora)
| Puerta | Acción cuando se autorice | Evidencia / condición |
|---|---|---|
| 0. Alcance | Confirmar proyectos, candidato Git, responsables, ventana, costes y destino aislado. Coordinar freeze de QA compartido. | Aprobación Guillermo y separación QA/producción. |
| 1. Seguridad | MFA y recuperación de master, Supabase, Cloudflare, GitHub, Drive y Brevo; inventario de credenciales/secretos, alcance mínimo, RLS, permisos por rol, acceso cruzado por ID, SECURITY DEFINER/EXECUTE, expiración/revocación, OTP/rate limits, webhooks, media. No relajar permisos ni rotar secretos sin plan y aprobación. | Pruebas positivas/negativas en QA, hallazgos críticos cerrados. |
| 2. Cobertura | Conciliar schema real con la matriz del 30 dic. Ampliar COPY_TABLES y el SQL de fingerprints a todas las relaciones, revisar esquema administrado y personalizado, roles, ACL/índices/constraints, Auth, Storage, medios, Edge/config y cron. | Catálogo completo e inventarios antes/después coincidentes, sin exclusiones silenciosas. Destino de restore separado autorizado, local o alojado. |
| 3. Custodia/captura | Clave de recuperación offline y copia custodiada aparte; runner con certificado público fijado y permisos mínimos. Capturar datos, roles, schema, historial de migrations, Auth/identidades/MFA, Storage binarios, R2 media activo, código/Edge y configuraciones. Secretos bajo custodia separada. Freeze verificado de escrituras, Auth, workers y cron en origen autorizado. | Snapshot consistente, conteos COPY, hashes e inventarios; ningún secreto en GitHub/chat. Detener si falta una dependencia. |
| 4. Redundancia | Copias cifradas independientes en R2 y Google Drive, con prefijos/credenciales dedicados. Recibos autenticados fuera del runner; comprobar lectura íntegra de cada ciphertext y dependencias. | Dos copias completas, validadas y recuperables. No habilitar GC/retención destructiva. |
| 5. Recuperación | Recuperar desde cada destino de forma independiente, descifrar offline, restaurar en entorno separado, no en origen. Mantener correo real/cron desactivados. Verificar Auth/login/revocación, Solo/Team/Pro, agenda/citas, sucursales/roles, binarios y pérdida de un proveedor. | Restore funcional desde cada copia, RPO/RTO medidos, evidencia privada y corrección de hallazgos. No afirmar tiempo ni máxima pérdida sin medir. |
| 6. Producción | El runner actual rechaza producción: preparar adaptación productiva separada, no cambiar el ref en caliente. Solicitar autorización explícita y validar destinos/llaves. Hacer respaldo inicial productivo y recuperación aislada antes de aceptar datos reales; conciliar SQL y ejecutar puertas de release. | Seguridad y dos copias productivas comprobadas, restore verificado, plan de rollback y aprobación formal. |
| 7. Operación | Solo tras autorización: programación, alertas por error/antigüedad, control de costos, recuperación periódica. Propuesta de frecuencia diaria y antes de cambio crítico; retención candidata 7 diarias/4 semanales/2 mensuales del planner previo, sujeta a costo, volumen y necesidades. | Estado por destino y recibos, no declarar RPO de 24 h garantizado; retención destructiva/GC quedan desactivados hasta revisión específica. |

## Gap detectado y preparación concreta
- El inventario fijo v2 tiene 36 relaciones, incluidas Auth/Storage/migrations, y es anterior al crecimiento del proyecto. La comparación del 30 dic observó 54 tablas de aplicación en QA, sin contar Auth/Storage/migrations. No se afirma cobertura completa de ninguna copia. Antes de capturar se deberá ampliar coherentemente COPY_TABLES y qa_source_inventory.sql para incorporar ausencias, Admin, incidencias y demás tablas vigentes.
- qa_catalog_coverage.sql (metadatos, no ejecutar ahora) y catalog_coverage.py verifican conjunto exacto de relaciones de los catálogos QA antes/después, bloquean cualquier tabla nueva/ausente y exigen adjuntar instantáneas con SHA-256 al wrapper qa_capture_verified.py antes de cifrar. Es un control de alcance, no autentica la fuente ni certifica el esquema gestionado completo.
- ops/backup/README.md y QA-LIVE-CAPTURE.md: runner existente QA, cifrado, recibos, captura congelada y restore. No usar stage directamente para evadir el control.
- ops/qa/PRODUCTION-SCHEMA-RECONCILIATION-20261230.md: inventario vivo previo y grupos de migración.
- ops/PRO-LAUNCH-RUNBOOK.md: gates, rollback y operaciones sensibles.

## Emergencia (futuro)
Detener nuevas operaciones afectadas en caso de corrupción, fuga o indisponibilidad grave; preservar evidencia, delimitar alcance y avisar a Guillermo. Recuperar en destino aislado y verificar integridad y escrituras posteriores. No conmutar ni restaurar producción sin consentimiento específico; no borrar origen. No confiar en copia posiblemente contaminada sin análisis. Si ambos respaldos fallan, no declarar protección activa ni aceptar nuevas altas hasta resolver.

**Esta entrega es solo código y documentación offline. No consulta Supabase, captura, cifrado, transferencia, restore, cambio de accesos, automatización ni contratación.** No hay runner de producción ni recuperación operativa todavía. La siguiente acción es autorización supervisada, no botón.
