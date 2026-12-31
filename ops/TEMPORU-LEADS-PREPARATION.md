# Temporu Leads — diseño de alcance futuro (sin implementación)

Objetivo: CRM comercial interno, no aplicación de clientes. Empieza con Negocios tras cerrar Solo/Team/Pro. Salud queda fuera del alcance inmediato; el modelo admite una división futura sin activar servicios médicos.

## MVP
- Dentro de Admin: enlace destacado a Leads, bajo Negocios. Mapa comercial y CRM deben compartir prospectos, no duplicar registros.
- Embudo mínimo: Nuevo → Por contactar → Contactado → Demo → Cotización → Ganado / Perdido. Agregar fecha próxima acción, responsable, notas y motivo de pérdida; evitar automatización de mensajes o scraping.
- Captura manual primero; Google Places solo después de configurar claves, facturación, cuota y validar términos de almacenamiento/uso. Reutilizar el ID de lugar de la tabla prospectos existente, conservar solo datos propios necesarios autorizados. No copiar listados masivamente. Reconsultar datos del proveedor donde corresponda; distinguir potencial de cliente actual.
- Conversión: vincular un prospecto ganado al ID de titular/negocio real tras alta autorizada, sin crear cuentas ni suscripciones automáticamente. Una marca Pro cuenta como cliente, sus sucursales no multiplican altas. Excluir pruebas.
- Indicadores: próximos seguimientos, cotizaciones abiertas, conversión mensual, nuevos clientes vs meta 10; reportar por giro/ciudad y respetar separación por master.

## Modelo por definir
Prospecto (identificador, división, giro, nombre/contacto propio autorizado, lugar de proveedor opcional, etapa, próximo seguimiento, notas, asignación, negocio vinculado opcional). Historial de transiciones/actividades y tareas separadas, acceso exclusivamente master comprobado servidor-side y auditoría. Nunca compartir prospectos con tenants ni mezclar información clínica de futuros pacientes. Definir permisos y retención previa, exportación sin datos innecesarios y política de borrado.

## Secuencia
1. Definir flujo mínimo y reutilización de tabla del mapa; mocks sin cambios de DB.
2. Al cerrar Pro y obtener aprobación, migración aditiva QA con RLS/roles, historial y deduplicación controlada; pruebas de aislamiento.
3. UI QA de listado/embudo y ficha; integración mapa/seguimiento sin envío automático, pruebas sintéticas.
4. Solo después de aceptación, revisión seguridad y aprobación explícita, promover a producción. No iniciar Salud ni contratar proveedores desde esta preparación.
