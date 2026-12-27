# Temporu Pro — validación de roles y operaciones con JWT real (QA)

Fecha: 27 de diciembre de 2026, hora de México. Código de referencia en desarrollo/pro: 67882dc347b7ec13c0c553df1a4e72e076f7541d. Supabase: Temporu-Test únicamente. Producción y planes públicos intactos. No se enviaron correos, no se cambió Auth/OTP, no se cobraron citas ni se modificó ningún dato preexistente.

## Alcance y resultados

Se crearon cinco identidades sintéticas confirmadas por API administrativa de Auth (cuatro participantes + dueño de marca ajena), dos marcas, tres sedes propias de la prueba, cuatro citas iniciales y una cita futura. Se usaron sesiones **reales** de Auth por contraseña efímera, autorización de RPC PostgREST con JWT de cada identidad y permisos comerciales existentes. Contraseñas y tokens permanecieron en memoria del helper QA: no se almacenaron ni incluyeron en la evidencia. Las pruebas no dependen del OTP real y no sustituyen la aceptación visual de la app con sesión.

| Comprobación real | Resultado |
| --- | --- |
| Dueño: alcance de dos sedes, agregados de $600 MXN de citas confirmadas, exportación y sin datos personales en reporte | PASS |
| Gerente general: dos sedes, sin importes y sin exportación cuando no se autoriza | PASS |
| Administrador local: únicamente Centro; un confirmado y un cancelado; exportación sin importes | PASS |
| Usuario externo: alcance vacío y denegación de dashboards, aun con un JWT real | PASS |
| Aislamiento entre marcas: los cuatro perfiles rechazados por API en la marca ajena | PASS (incluido en cuatro casos anteriores) |
| Intento de conceder finanzas desde sesión AAL1, sin MFA reciente | PASS: denegado 42501 |
| Gerente intenta revocar acceso de administrador | PASS: denegado 42501 |
| Dueño revoca administrador; el mismo JWT de administrador ya existente pierde scope y consulta | PASS |
| Gerente con permiso operativo lee dos agendas sin importes; no lee la marca ajena ni reportes financieros ni modifica profesionales sin permiso | PASS |
| Administrador con permiso operativo lee solo su agenda sin importes; sucursal principal y ajena, finanzas y outsider rechazados | PASS |
| Administrador con permiso staff crea un profesional sintético en su sede; lectura posterior confirma; intento en sede ajena y gerente sin permiso rechazados | PASS |
| Administrador cancela cita futura de su sede, lectura confirma cancelada; intento sobre principal rechazado | PASS |
| Agregados del dueño de las citas de la fecha inicial permanecen en $600 MXN | PASS |

Primer conjunto: HTTP 200, 7 comprobaciones agregadas, logout_ok=true. Segundo conjunto: HTTP 200, 5 comprobaciones agregadas, logout_ok=true. La preparación inicial requirió ajustar la longitud de contraseña sintética al límite del proveedor; el primer ensayo de cancelación usó código UUID con guiones fuera del formato de la API pública. Se corrigió exclusivamente la cita ficticia con `public.make_code()` (32 hex, sin exponerlo); la repetición aprobó por completo. No fueron defectos confirmados del producto. No se prueba MFA exitoso AAL2, entrega real de invitaciones, creación de contraseña, ni login visual en navegador.

## Limpieza e integridad

El helper temporal `qa-pro-role-smoke` queda en versión 5 con JWT requerido y respuesta 404, sin lógica operativa. Se comprobó ausencia de sesiones activas, sin membresías o invitaciones de terceros. Con aprobación explícita del propietario se eliminaron exclusivamente las cinco identidades marcadas, tres negocios ficticios, cinco citas, un profesional, dos asignaciones y aliases de la prueba. Baseline antes y después: negocios 3; citas 16; Auth usuarios 1; masters 1; marcas Pro 0; locales Pro 0; asignaciones Pro 0; aliases 3. Cero identidades de la prueba restantes. No se tocaron medios, datos preexistentes, producción o conexiones de email.

## Puertas de salida

La porción de alcance/finanzas/exportación/revocación y operaciones de la puerta JWT real queda aprobada para esta versión de QA. Falta aceptación visual móvil/escritorio con sesión, aceptación real de invitación/MFA positivo y OTP/recuperación; OTP se mantiene pausado por instrucción del propietario (ver qa-auth-otp-diagnostico.md). Respaldo y restauración real aislada, políticas comerciales y aprobación explícita de lanzamiento permanecen pendientes. NO GO comercial; no retirar guard de publicación ni fusionar a main.
