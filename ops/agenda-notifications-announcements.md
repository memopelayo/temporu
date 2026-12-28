# Centro de notificaciones — futuro panel de comunicados de Temporu

Estado: interfaz receptora preparada; publicación de comunicados aún no habilitada. Los avisos de agenda existentes siguen funcionando con sus RPC y permisos actuales. No mostrar comunicados de ejemplo ni habilitar escrituras públicas.

## Contrato futuro
El feed autenticado unificado conserva `{unread,items}`, el orden (no leídos primero, después por fecha descendente), el máximo de 60 por página y los UUID de lectura. La interfaz admite una nueva variante:
```json
{"id":"UUID","kind":"announcement","title":"Título de comunicado","body":"Texto plano del comunicado","event_at":"ISO-8601 UTC","is_read":false}
```
El identificador de cada entrega debe ser inequívoco entre agenda y comunicados. El contador debe incluir ambos orígenes para el usuario autenticado. La confirmación de lectura deberá aceptar los identificadores de ambos sin marcar mensajes de otra cuenta, negocio o destinatario. El texto se escapa, no se interpreta como HTML, y conserva saltos de línea.

## Pendiente del Dashboard de Guillermo
- Edición, vista previa, publicación programada/inmediata y expiración si se decide; definir los permisos del operador de la plataforma antes de habilitarlo.
- Definir destinatarios (todos o por plan/negocio, y roles si procede), almacenamiento privado, validación y auditoría exclusivamente en servidor. El cliente no escribe comunicados ni decide a qué destinatarios tiene acceso.
- Ampliar en migración separada y primero en QA los RPC existentes para servir/confirmar lecturas de entregas de comunicados, manteniendo los permisos de agenda. No requiere exponer claves administrativas al navegador.
- La interfaz distingue los avisos de actividad por icono y los comunicados con marca Temporu. La campana se balancea con suavidad mientras existan pendientes y respeta la preferencia de movimiento reducido.

No forma parte de esta entrega el Dashboard de escritura ni su almacenamiento/publicación/envío. No hay push, correo ni WhatsApp nuevos.
