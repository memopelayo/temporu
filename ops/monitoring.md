# Monitoreo técnico de Temporu
- Ruta de operación: /app/ops/ (master autenticado, autorización validada por PostgreSQL).
- Recolector de señales del navegador: error de JavaScript, promesa rechazada, script/hoja CSS fallida, API de Supabase lenta (20 s), error HTTP 5xx o red, agenda vacía (20 s), reporte manual de recuperación.
- El recolector funciona sin bloquear operaciones y sólo transmite cuatro categorías permitidas; no transmite nombres, correos, teléfonos, códigos de cita, contenido de formularios, URL, mensajes, cuerpos HTTP, stack, identificadores de negocio o usuario.
- Las señales anónimas pueden falsificarse; no deben disparar acciones de negocio. El almacenamiento se agrupa por día, pantalla, tipo, módulo y navegador (máximo 1024 grupos diarios y 1000 eventos por grupo). Se limita envío por página y se conserva una cola local de hasta 12 grupos.
- La consulta administrativa muestra 30 días y hasta 250 grupos recientes. No hay notificación retroactiva ni diagnóstico de la causa exacta sólo a partir de una señal.
- Pendientes: correo de alertas con destinatario autorizado y rate limit; comprobación de disponibilidad externa independiente de Supabase; acceso al reporte manual desde menús normales; borrado diario incluso sin tráfico. La primera señal de cada día limpia grupos de más de 30 días.
