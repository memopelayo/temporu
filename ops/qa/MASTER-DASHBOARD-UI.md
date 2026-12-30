# Panel maestro — primera etapa de UI
Usa exactamente los RPC, permisos y controles del panel v1. No hay cambios en Supabase ni nuevos permisos.

- Inicio: cuatro KPIs de la bandeja existente; seguimiento de altas prioritarias, negocios a contactar, registros por plan con enlace filtrado, resumen técnico con estados desconocidos explícitos. Los registros no equivalen a clientes pagados: pueden incluir sucursales y pruebas.
- Negocios: filtros locales por nombre/liga/giro, plan, estado registrado y clasificación de prueba; conservan acciones y validaciones preexistentes. El seguimiento abre el registro correspondiente.
- Sistema: métricas existentes agrupadas; consultas puntuales de proveedores al entrar, igual que antes.
- Ajustes: historial, sesión y herramienta temporal de pruebas sin cambiar sus protecciones.
- Móvil y escritorio: CSS aislado al home master; al abrir el alta se recupera el layout existente.
- Contabilidad/objetivo mensual: no se estima dinero, cobros ni altas por mes sin datos adecuados; no se añade suscripción/pasarela.
- Pruebas: módulo de proyección sin credenciales y prueba browser con SDK simulado en CI. Sesión master real todavía se valida por Guillermo.

## Ajuste de navegación y operación
- Navegación inferior Inicio / Negocios / Ingresos / Mensajes / Ajustes. Campana superior abre la bandeja de atención; sistema dentro de Ajustes y acceso desde Inicio.
- Mensajes manuales: todos, plan o registro de negocio; título, texto, prioridad y últimos 100 envíos. Destinatarios existentes al enviar; leyendo la campanita se guarda el estado por usuario. No manda SMS, WhatsApp ni correo.
- Ingresos: registro manual de importes efectivamente recibidos, fecha y referencia; total del año y últimos 100; vencimientos existentes. No cambia plan ni fecha de renovación, no cobra ni calcula suscripciones.
- QA migrations 20261230150119 y 20261230151017. Prueba rollback de envío, pago, rechazo no-master, mensaje y lectura en campana Solo. No se enviaron comunicados reales.
