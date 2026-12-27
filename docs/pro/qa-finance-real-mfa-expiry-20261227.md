# QA Pro — MFA financiero real y vigencia local (2026-12-27)

**Entorno exclusivo:** Temporu-Test (`rtvtfhdwfemyjfqjpnrm`). Sin cambios a producción, Solo/Team públicos, OTP por correo o demo persistente.

## MFA financiero: aprobado con sesiones reales
Se crearon dos usuarios autenticados sintéticos confirmados, una marca temporal con dos locales y una cita ficticia de MXN 400. Con Supabase Auth y dos sesiones reales, se evaluó:
1. Dueño inicialmente AAL1.
2. Concesión de finanzas sin MFA bloqueada con 42501.
3. Gerente sin importes, incluyendo exportación.
4. Alta, desafío y verificación real TOTP: sesión AAL2.
5. Concesión financiera aceptada con MFA reciente.
6. Gerente ve exactamente MXN 400 en reporte/exportación.
7. Gerente no puede autoasignarse permisos.
8. Revocación efectiva inmediatamente en la misma sesión del gerente, sin importes.

**8/8 aprobados.** No se envió correo ni SMS. No se registró ningún código TOTP, secreto ni contraseña. Ambas sesiones cerradas. Helper `qa-pro-finance-smoke` sustituido por versión 2 (JWT requerido, siempre 404). Usuario autorizó limpiar exclusivamente fixture; limpieza confirmada: 0 cuentas, negocios y citas temporales. Los 3 usuarios de demo y 3 sucursales se conservaron.

## Vigencia
Fallo reproducido con zona horaria de sesión adelantada respecto de México: `pro_public_locations` devolvía 0 sucursales el día local de vencimiento. Causa: comparación con `current_date`, en lugar de `public.city_today()` como la marca.
- Candidato: `supabase/candidates/pro_expiry_mexico_v1.sql`.
- Fixture: `supabase/tests/pro_expiry_mexico_qa.sql`.
- 3 comprobaciones aprobadas tanto en ensayo revertido como después de aplicar `pro_expiry_mexico_v1` exclusivamente en QA.
- Verificada herencia de vigencia de marca, cierre después de vencimiento y conservación de EXECUTE para público.
- El asesor de seguridad indica acceso SECURITY DEFINER desde roles públicos/autenticados. Se conserva a propósito para el listado público de sucursales, que solo devuelve nombre, slug, slug local y dirección de marcas activas. No se amplió ACL.
- Ambos archivos integrados en generador de ensayo.

## Pendiente
OTP de correo sigue aplazado por instrucción del usuario. Falta repetir el recorrido MFA desde la interfaz web (las sesiones y RPC ya se probaron de verdad), verificar aceptación visual completa y preparar checklist de publicación final sin desplegar producción.
