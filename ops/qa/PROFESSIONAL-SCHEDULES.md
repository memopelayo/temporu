# Horario profesional y vacaciones (QA solamente)
- Alta: nombre y función; weekly_hours NULL hereda el horario y descanso de la sucursal. Editar una semana completa (cualquier día de descanso); checkbox restablece herencia.
- Reservas públicas normales y reagendado: hoy + 13 días. Enlace directo de ausencia: misma ventana. Agenda manual conserva su alcance anterior.
- Horario personal limita disponibilidad normal y excepcional; la excepción de sucursal sigue autorizada para quien no tenga una restricción individual incompatible.
- Cambio de horario con citas futuras afectadas: vista previa transaccional, permiso explícito del operador y casos de ausencia con enlace directo; no duplica bloqueos ni citas. Vacaciones: inicio/fin inclusive, máximo 366 días por periodo; bloqueos fechados se extinguen de forma natural para disponibilidad futura. Botón de desactivación indefinida existente conservado, incluidas sus condiciones del plan.
- QA migration 20261230072441, applied exclusively to rtvtfhdwfemyjfqjpnrm. No production database or application modifications.
- Verification: node --test tests/staff-hours.test.mjs; supabase/tests/professional_weekly_hours_qa.sql on QA in transaction/rollback (Solo, Team, Pro).
