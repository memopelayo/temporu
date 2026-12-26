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
