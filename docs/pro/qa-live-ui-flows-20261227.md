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
El runner local no tenía Chromium; GitHub Actions proporcionó navegador real. Intento de link sintético redirigía al Router QA (la URL /app/ no está permitida para ese magiclink), así que no se usó ni se alteró Auth; el login por contraseña del navegador real sí pasó. Primera revisión de ancho no equivale a aceptación visual completa. OTP/recovery siguen aplazados. Segunda corrida de MFA interactivo iniciada por separado. Limpieza de fixture tras las pruebas, autorizada por el dueño.
