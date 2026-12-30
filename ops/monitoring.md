# Monitoreo técnico de Temporu
- Ruta de operación: /app/ops/ (master autenticado, autorización validada por PostgreSQL).
- Recolector de señales del navegador: error de JavaScript, promesa rechazada, script/hoja CSS fallida, API de Supabase lenta (20 s), error HTTP 5xx o red, agenda vacía (20 s), reporte manual de recuperación.
- El recolector funciona sin bloquear operaciones y sólo transmite cuatro categorías permitidas; no transmite nombres, correos, teléfonos, códigos de cita, contenido de formularios, URL, mensajes, cuerpos HTTP, stack, identificadores de negocio o usuario.
- Las señales anónimas pueden falsificarse; no deben disparar acciones de negocio. El almacenamiento se agrupa por día, pantalla, tipo, módulo y navegador (máximo 1024 grupos diarios y 1000 eventos por grupo). Se limita envío por página y se conserva una cola local de hasta 12 grupos.
- La consulta administrativa muestra 30 días y hasta 250 grupos recientes. No hay notificación retroactiva ni diagnóstico de la causa exacta sólo a partir de una señal.
- Pendientes: correo de alertas con destinatario autorizado y rate limit; comprobación de disponibilidad externa independiente de Supabase; borrado diario incluso sin tráfico. La primera señal de cada día limpia grupos de más de 30 días.

## Reportes manuales
- Acceso desde Ayuda de Solo/Team, menú Mi empresa/Gestión de Pro y determinadas pantallas de error; sin botón flotante.\n- Motivo obligatorio, descripción opcional de hasta 300 caracteres escrita voluntariamente; no se adjuntan formularios, nombres de negocio, IDs de usuario ni trazas. Advertencia y bloqueo básico de correos, números largos, URLs y credenciales evidentes; no garantiza anonimización de texto libre.\n- Envío confirmado por servidor, reintento idempotente, hasta 100 reportes diarios por entorno. La descripción es visible sólo en el panel master y no se incluye en correo técnico. Retención en cascada con los grupos de incidencias.\n
## Monitoreo v2 (QA)
- Panel master con tarjetas, filtros combinables, paginación, selección y exportación TXT/JSON completa o filtrada. UUID identifica grupo diario; ERR identifica el patrón pantalla/tipo/módulo/navegador (no causa raíz).
- Catálogo explícito de diagnósticos, severidad, umbral por día UTC, reapertura y registro de cambios de estado. Sólo el master puede consultar/revisar. El umbral de un patrón bajo no certifica el origen.
- Captura adicional acotada: código HTTP 5xx, clase de excepción enumerada, SO y commit del build QA; última muestra por grupo. Anónimo y no verificado. No captura URL, stack crudo, mensajes, cuerpos, plan real, IP, ni negocio/usuario; no puede correlacionar con logs de servidor sin evidencia adicional. Eventos antiguos no se enriquecen retroactivamente.
- Exportaciones excluyen texto libre de usuarios y operador. Las notas permanecen visibles en detalle master. Selección persistente entre filtros hasta actualizar; los reportes reflejan el conjunto cargado dentro de 30 días.
