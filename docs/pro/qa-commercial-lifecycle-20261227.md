# Pro — QA comercial ampliado (2026-12-27)

Proyecto exclusivo Temporu-Test: `rtvtfhdwfemyjfqjpnrm`. No se modificó producción ni el demo persistente del usuario.

## Evidencia ejecutada
- `supabase/tests/pro_commercial_qa.sql`: aprobado.
- `supabase/tests/pro_commercial_lifecycle_extended_qa.sql`: 22 comprobaciones aprobadas; transacción revertida.
- `supabase/tests/pro_invites_mfa_qa.sql`: aprobado; transacción revertida.
- El script ampliado se incorporó al generador de ensayo `ops/qa/pro_sql_rehearsal.py`.
- Comprobación posterior: 0 fixtures comerciales residuales, 0 correos de prueba temporales, 3 cuentas y 3 sucursales de demo conservadas.

La ampliación comprueba autorización, idempotencia, capacidad, aislamiento, suspensión, reanudación, vencimiento, renovación, reservas públicas y conservación de citas. La prueba MFA SQL valida sesión inexistente, sesión antigua y autorización reciente simulada; no sustituye una sesión real con TOTP.

## Siguiente
1. Validar el MFA financiero mediante una sesión real y un autenticador TOTP generado en memoria con cuentas sintéticas separadas. Comprobar denegación sin MFA, concesión tras MFA y revocación efectiva. Mantener OTP por correo pausado.
2. Corregir discrepancia detectada por inspección: `pro_public_locations` usa `current_date` para sucursales mientras `temporu_pro.active_brand` usa `public.city_today()` (México). En un servidor con fecha UTC adelantada, puede ocultar sucursales antes de acabar el día local de vigencia. Alinear ambas reglas y añadir prueba de límite horario. No se aplicó ningún cambio funcional en esta revisión.
3. No modificar las tres cuentas de demo ni sus datos mientras Guillermo esté evaluando la interfaz. Ninguna promoción a main ni publicación Pro autorizada por esta revisión.
