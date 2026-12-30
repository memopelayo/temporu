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

## Seguimiento comercial
- Meta mensual personal, por defecto 10; se reinicia el cálculo del avance cada mes, no la meta. Cuenta altas principales instaladas por el master que no estén marcadas como prueba.
- Alta: fecha real almacenada en la base. Renovación: vencimiento oficial si existe; de lo contrario aniversario del alta, editable como fecha administrativa sin cambiar el acceso, estado ni vigencia del plan. Sucursales heredan la renovación de la marca principal y no cuentan por separado.
- Avisos internos: próximos 30 días (tramos 30/15/7/1, hoy y vencidos), una tarjeta por negocio, sin avisos externos ni jobs de calendario.
- Historial de comunicados: destinatarios, fecha, prioridad y cantidad de usuarios que marcaron leído.
- Migration QA 20261230152728; smoke rollback de meta, fecha a 15 días, rechazo no-master. QA demo creados sin marca de prueba cuentan como altas hasta que se clasifiquen.

## Comunicados
- El destinatario puede marcar una notificación como leída de forma individual o todas las visibles. La vista principal solo muestra pendientes; las leídas recientes conservan el historial. El control es por usuario y utiliza el RPC existente.
- Al elegir un negocio específico, el master puede filtrar los nombres sin acentos y seleccionar explícitamente el destinatario. No cambia el envío a todos o por plan.
- La automatización de recordatorios de renovación se mantiene pendiente de definir el registro manual de una renovación y el cambio de ciclo. No hay envío automático nuevo en esta entrega.

## Ficha de negocio y programación
- Negocios: lista compacta, detalle con mensaje al negocio, renovación, plan, pagos, usuarios, notas, auditoría y acciones delicadas de prueba. Mismo Dashboard.
- Comunicado inmediato o programado en zona CDMX; destinatarios se capturan al programar; se muestra en la campana al llegar la hora, sin correo o WhatsApp. Se puede cancelar mientras esté programado.
- Renovación manual: pago y siguiente aniversario en una operación; no cobra. Vencimiento oficial existente se amplía; si no existe se actualiza el seguimiento administrativo. La tarea diaria QA a las 09:00 CDMX prepara avisos a 30,15,7,1 y 0 días, solo al dueño, sin duplicarlos, excluye pruebas marcadas y sucursales, y oculta avisos obsoletos. 
- Permisos: el master del negocio puede desactivar/reactivar admin Team o retirar asignación Pro. La creación de nuevos accesos Pro queda con el dueño, sin eludir su verificación. Recuperación usa el cliente auth aislado existente. No se revocan sesiones globales ni se introduce un tercer estado de negocio; se conserva modo consulta/gestión comercial Pro.
- Pruebas SQL rollback: horario futuro, cancelación, nota, renovación/aviso anterior, acceso Team, denegación no-master. No se borraron datos ni se enviaron correos.
