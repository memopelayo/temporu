# Temporu — Preparación de operación comercial, 30 dic 2026
Estado: candidato de QA, no lanzamiento ni permiso para clientes reales. Seguridad/respaldos quedan diferidos por decisión de Guillermo hasta confirmar el primer cliente, **antes de almacenar sus datos reales o los de su clientela**. Referencia: ops/SECURITY-BACKUP-ACTIVATION.md.

## Tarifas de referencia
MXN, anual, cobro manual fuera de la app. No se activa pasarela ni débito automático. No se inventa fecha de fin, cupo de promoción, impuesto incluido o garantía de precio futuro.

| Plan | Precio anual | Capacidad | Alcance comercial |
|---|---:|---|---|
| Solo | $3,500 | 1 profesional / 1 local | Agenda y reservas individuales, clientes |
| Team | $4,500 | hasta 4 profesionales / 1 local | Coordinación de equipo, administrador opcional, comparativos y reportes agregados |
| Pro | $7,900 lanzamiento / $8,900 regular | 2 locales incluidos, hasta 5; 12 profesionales activos por local | Roles, gestión multisucursal, comparación global, configuración por sucursal |

| Sucursales Pro | Lanzamiento | Regular |
|---:|---:|---:|
| 1–2 | $7,900 | $8,900 |
| 3 | $10,400 | $11,900 |
| 4 | $12,900 | $14,900 |
| 5 | $15,400 | $17,900 |

Adicional Pro: $2,500 lanzamiento o $3,000 regular por sucursal/año. No prometer prorrateo, reducción de plan o transferencia de titular; aún se deben decidir y preparar las operaciones seguras. No vender Pro hasta aprobación expresa de oferta, cupo/duración y condiciones de renovación. No asegurar que se mantiene precio de lanzamiento año siguiente. Confirmar precio final, impuestos/facturación aplicables y documentos legales con titular/asesor antes de vender; esto no es un contrato.

## Flujo comercial propuesto (manual)
1. Prospecto por WhatsApp: preguntar nombre del negocio, giro, número de locales, cuántos atienden en cada local, y quién organizará la agenda. No pedir credenciales, datos de clientes ni expedientes.
2. Recomendar Solo / Team / Pro según límites vigentes; un profesional no requiere cuenta. Dueño y administradores autorizados sí. Si una persona atiende y es dueño/admin usa ese rol. Explicar demo con datos ficticios, liga pública y posibilidad de reservar sin cuenta.
3. Entregar cotización anual con plan/capacidad, importe, fecha de vigencia de la oferta y renovación acordada por escrito, forma de pago y condiciones vigentes. Si es Pro, mostrar dos locales incluidos y totales por adicionales; condición de lanzamiento **a confirmar antes de prometer**.
4. Primer prospecto convertido: confirmar compromiso comercial, solicitar autorización de seguridad y respaldos antes de alta real. Completar puertas de seguridad/restore y piloto. Pro adicionalmente requiere publicación autorizada. No prometer una fecha de puesta en marcha hasta aprobar gates.
5. Con autorización comercial/técnica: comprobar pago recibido fuera de Temporu; registrar manualmente en Admin (importe, fecha y referencia, sin datos de tarjeta); alta, instalación asistida, dueño y roles, servicios/horarios, foto de local/logo, liga; comprobar reserva de prueba y entrega al dueño. Registrar negocio de prueba como tal, no contarlo como alta real.
6. Renovación: revisar avisos internos de 30/15/7/1 días y dueño; contacto manual conforme a condiciones acordadas y renovación tras recibir pago. No cobro automático ni cambio de plan implícito. Guardar vigencia, monto y comprobante/referencia; la reactivación debe corresponder al caso auditado.
7. Seguimiento: meta 10 altas mensuales; clasificar prospectos manualmente, no confundir pruebas ni sucursales con clientes nuevos. Panel actual no es CRM; no añadir módulo sin demanda real.

## Mensajes orientativos para copiar (no se envían)
- Contacto: “¡Hola! Gracias por tu interés en Temporu. Para recomendarte un plan, ¿qué tipo de negocio tienes, cuántas personas atienden y cuántas sucursales manejas? Te puedo mostrar una demo con datos de ejemplo”.
- Pro: “Temporu Pro está diseñado para varias sucursales. El candidato de lanzamiento contempla 2 locales incluidos por $7,900 MXN al año, hasta 12 profesionales activos por local. Confirmamos disponibilidad, precio de los adicionales y condiciones de renovación antes de contratar”. No enviar como oferta comprometida antes de aprobación.
- Renovación: “Hola, [negocio]. Tu anualidad de Temporu vence el [fecha]. Podemos confirmar contigo el precio y las condiciones de renovación vigentes. El pago es manual, no se hace ningún cargo automático”.

## Decisiones pendientes de Guillermo
- Elegibilidad, duración/cupo exacto y renovación de promoción Pro.
- Política de altas, cancelaciones/reembolsos y facturación/impuestos; validación jurídica/contable de términos y aviso de privacidad.
- Cambio de titular, reducción de locales o downgrade; mantener bloqueo hasta solución autorizada.
- Aceptación funcional QA final, seguridad/respaldos activa y comprobada antes de datos reales, fecha de publicación y aprobación de candidato. No activar producción ni contactar prospectos desde este documento.

## Ajustes de copy QA
Portada y FAQ corrigen la afirmación de que cada profesional entra a su agenda. La FAQ visible y JSON-LD coinciden; máximo 5 sucursales y precio anual/manual claro. Sin ampliar promesas ni cambiar funcionalidades, precios o plantillas legales. Mantener el diseño existente y WhatsApp como canal de consulta manual; no afirmar automatización.
