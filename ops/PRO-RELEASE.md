# Temporu Pro — bloque 3
Rama desarrollo/pro, basada en el lanzamiento Solo/Team. Candidatas SQL de bloques 1 y 3 aplicadas exclusivamente en proyecto QA rtvtfhdwfemyjfqjpnrm.
## Implementado
- pro_activate: instalación comercial por service_role con plan activo; crea marca y sucursal principal; no es un checkout.
- pro_create_location: dueño con plan activo, capacidad contratada, slug único, datos locales y catálogo/horarios copiados en transacción. Profesionales se agregan después en la agenda local.
- pro_locations: listado del dueño y capacidad.
- pro_public_locations: selector de reserva y resolución de liga anidada. principal identifica el local de origen; otros usan sufijo del slug. Se preservan las ligas planas, la liga de marca muestra selector cuando hay más de una ubicación.
- Límite de 12 profesionales activos por local en servidor y UI. Plan Pro de desarrollo: $7900 por año, 2 locales incluidos; 5 máximo, aumento de capacidad comercial aún pendiente.
- UI Mi negocio > Sucursales y agenda existente por local. Configuración de foto/horarios/equipo usa las pantallas existentes; revisar media e identidad compartida.
## Evidencia
supabase/tests/pro_locations_qa.sql pasó en transacción rollback: copia independiente, dos locales, bloqueo de tercero sin capacidad, acceso externo rechazado, bloqueo de profesional 13. Sintaxis JS y resolución de ruta anidada probadas localmente.
## Pendientes
En QA está solo la migración, la rama web aún necesita despliegue específico y prueba de navegador. No fusionar con main sin completar permisos de lectura/escritura para gerente y admin local, permisos de estadísticas/exportación, expiración y revocación integral de accesos de locales secundarios, coherencia de slugs al editar, logo común y foto local, alta comercial, cambio de capacidad, respaldos, prueba de privacidad de enlaces y aceptación móvil. Los delegados Pro no reciben membresías Team automáticamente. Pro scope anterior está probado solo para alcance, no para operaciones. No publicar precios hasta listo.


## Bloque 4 — dashboards y reportes
- pro_dashboard en QA, con periodos de hasta 366 días, comparativo mensual, por servicio y profesional, ocupación de hoy mediante cálculo existente, anteriores y valor reservado. El status de la agenda no acredita realización o cobro; se usa horario transcurrido, citas confirmadas y canceladas.
- Dueño desde Mi negocio > Resumen global. Gerente/administrador sin membresía convencional entra con su login habitual. Acceso explícito /app/?pro=<uuid de marca> para cuentas mixtas. Admin local queda limitado a su local. Delegados requieren statistics; exportación requiere export; los importes se omiten en todos los niveles si no tienen finance.
- CSV consolidado de agregados por sucursal/mes/persona/servicio; sin información personal de clientes.
- Prueba transaccional QA: dueño ve $600; gerente ve dos locales y ningún campo económico, sin exportación; administrador ve un local, puede exportar sus agregados sin importes; externo rechazado. 
- Pendiente: despliegue web QA y revisión iPhone/desktop; operaciones de agenda del gerente/admin, selector de marcas con nombres si usuario tiene varias, flujo de alta de delegados, revocación por cambio de dueño y suspensión/renovación en todos los accesos, exportación de detalle de citas si se aprueba, gráficos visuales refinados, respaldo/recuperación.

## Bloque 5 — seguridad y operaciones
- Migraciones `pro_operations_security_v1.sql` `pro_catalog_and_legacy_guard_v1.sql` y `pro_legacy_membership_guard_v1.sql` instaladas solo en QA. El dueño asigna/revoca por email confirmado; sin cuenta previa, falta invitación por correo. Las asignaciones se vinculan al dueño que las autorizó. Los puestos son 1 gerente general y 2 administradores por local.
- El delegado opera con la interfaz existente de Team sin membresía directa ni RLS nueva. Agenda incluye clientes necesarios para crear citas; equipo incluye horarios y bloqueos; catálogo incluye precios públicos (no ingresos). Estadísticas, reportes financieros y exportación se mantienen separados. Pro no concede permisos financieros de Team. El permiso financiero requiere AAL2; falta integrar el desafío MFA en el formulario Pro.
- La activación, suspensión y fecha de expiración de marca se heredan a locales secundarios. Cambios independientes de plan de sucursal bloqueados; transferencia de dueño requiere procedimiento controlado. Capacidad comercial puede cambiarse por service_role sin quedar por debajo de locales existentes.
- Fixture QA en rollback: agenda local sin importes, cancelación y alta de equipo, gerente con dos locales, rechazo de acceso cruzado, revocación, suspensión, expiración, renovación, ACL anónima y capacidad. Pasó. QA no tiene marcas Pro reales.
- Frontend: administración de permisos desde Resumen global; nombres de marca y sucursales; panel de operaciones desde el dashboard de delegado. Pruebas de navegador y flujo de invitación pendientes.
- Respaldo: ampliar captura y restauración de `temporu_pro` (brands, locations, assignments, funciones, triggers, ACL). El runner empaqueta exportaciones congeladas, no prueba su contenido SQL ni genera dumps; no se considera verificada la restauración Pro hasta realizar prueba nueva. No repetir pruebas antiguas R2/Drive. Ejecutar `ops/backup/pro_restore_inventory.sql` en origen y destino y comparar inventarios; restaurar una fixture no vacía y repetir pruebas Pro.
- Despliegue: no modificar producción ni rama desarrollo/team-test; el entorno temporu-qa está restringido a team-test. Usar Worker QA Pro separado con token limitado o autorizar temporalmente la rama Pro en QA y planificar restauración del Worker QA anterior. Antes de la publicación, migrar administradores Team existentes antes de activar Pro (activación y nuevas membresías legacy bloqueadas mientras Pro está activo), permisos de lectura pública y legacy, transferencia de dueño y regresión completa.
