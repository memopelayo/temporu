# QA Pro — aceptación funcional en la app desplegada (2026-12-27)

Alcance exclusivo: Temporu-Test y Worker `https://temporu-pro-test.memopelayo.workers.dev/app/`. No producción, no OTP por correo, no cambios a la demo persistente ni al código funcional publicado.

## Primera corrida real
[GitHub Actions 52178817207](https://github.com/memopelayo/temporu/actions/runs/52178817207), rama aislada `revision/pro-flujos-reales-20261227`, commit runner `82b01944d3c65b204825fd87850b10bb0a2b7e35`: **24/24, cero fallas**. Chromium sobre sitio real, no mocks; cuatro perfiles iniciaron sesión por contraseña por la interfaz. Cada contexto independiente; navegación con guard contra el proyecto producción. No se guardaron credenciales en Git ni en logs; el bootstrap QA valida OIDC firmado para esa rama/workflow y se deshabilita al obtener credenciales.
- Dueño: agregado real de MXN 700 en 2 sucursales, filtro Centro (400), CSV financiero filtrado, acceso a gestión de administradores, ancho móvil.
- Gerente: dos sucursales, sin montos, exportación ni gestión de accesos sin permiso; abre agenda Centro y no ve cita de Principal; ancho móvil.
- Administrador: solo Centro, sin montos, CSV sin importes ni Principal, agenda Centro sin cita de Principal; ancho móvil.
- Externo: login válido pero acceso a la marca rechazado y sin KPIs.

## API pública real — 8 comprobaciones
2 lecturas anónimas: lista de dos sucursales y resolución del catálogo/profesional propio de Centro. 6 acciones: reserva sintética, referencia de seis caracteres separada de código privado de 32, referencia no permite consultar ni cancelar, consulta con liga privada, cambio de horario y cancelación. Se confirmó una cita pública cancelada en BD. Sin correo real ni envío de WhatsApp. La prueba de mutación fue por API real, **no por el asistente web de reserva**.

## Aclaraciones
El runner local no tenía Chromium; GitHub Actions proporcionó navegador real. Intento de link sintético redirigía al Router QA (la URL /app/ no está permitida para ese magiclink), así que no se usó ni se alteró Auth; el login por contraseña del navegador real sí pasó. Primera revisión de ancho no equivale a aceptación visual completa. OTP/recovery siguen aplazados. Segunda corrida de MFA interactivo aprobada. Limpieza de fixture confirmada con autorización del dueño.

## Segunda corrida — MFA en interfaz real y cierre
[GitHub Actions 52179255228](https://github.com/memopelayo/temporu/actions/runs/52179255228), commit runner `740912006981b4c9a22552646cba4370c9f8eb50`: **29/29, cero fallas**, incluye repetición del conjunto inicial y cinco comprobaciones adicionales. Dueño abre tarjeta real del gerente, solicita finanzas, configura autenticador TOTP mediante pantalla de producto, verifica código generado en memoria, confirma permiso persistido. Gerente en sesión real ve MXN 700 tras permiso; dueño quita permiso y la siguiente sesión real del gerente vuelve a ocultarlos. Sin volcar clave MFA, códigos, contraseñas ni JWT.

Limpieza autorizada: 4 cuentas sintéticas, 2 sucursales, 3 citas y dependencias del fixture, incluidas asignaciones, cliente ficticio y autenticador temporal. Verificación final: 0 cuentas, negocios, citas temporales; **3 usuarios y 3 sucursales de demo conservados**. Helper temporal `qa-pro-ui-fixture` v8 JWT obligatorio + respuesta 404; archivos de credenciales locales eliminados. El workflow de revisión y runner se conservan en la rama aislada como evidencia de esta corrida; no son un despliegue ni se deben rerunear sin provisionar fixture nuevo. Sin cambios en main, producción ni código funcional.

Siguiente: pulido UX visual con sesión, estados vacíos/error en app real; prueba del asistente web de reservas completo (la API pasó), OTP y recuperación (aplazados), auditoría y restauración integral; revisión comercial y aprobación de lanzamiento. No GO comercial todavía.
