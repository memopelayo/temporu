# Pro — cierre del bloque funcional (2026-12-27)

Proyecto exclusivo Temporu-Test, Worker QA: `https://temporu-pro-test.memopelayo.workers.dev`. Ramas revisión separadas de main; sin cambios funcionales, de diseño, OTP, correo ni producción. Demo persistente del dueño intacta.

## Primera prueba (interfaz real)
[CI 52180327104](https://github.com/memopelayo/temporu/actions/runs/52180327104), rama `revision/pro-cierre-bloque1-20261227`, commit `004bed35d6172520694c5edb3850442a9aad75b7`. Un dueño ficticio confirmado, marca de dos locales, sin citas iniciales, dos profesionales, dos servicios, un día cerrado. Chromium sobre la web desplegada y Auth/BD real. No se enviaron correos ni WhatsApp; el correo opcional quedó vacío.

23 comprobaciones aprobadas, una aserción fallida: se esperaba texto idéntico al mensaje inyectado de la respuesta HTTP 503, aun cuando apareció el control Reintentar. Se debe repetir la recuperación y verificar el mensaje efectivo sin exigir texto de prueba literal. No se concluye fallo de producto antes de esa repetición.

Aprobadas: dashboard inicialmente vacío (MXN 0, texto sin actividad, conservación de dos sucursales), rango inválido oculta exportación, inicio/cierre de sesión, sucursal inexistente controlada, selección de sucursal y dos profesionales, día cerrado sin horarios y botón deshabilitado, teléfono inválido no invoca reserva, reserva real con referencia distinta de liga privada, doble pulsación genera una única petición, referencia pública no abre cita, modificación real, segundo navegador ve el horario ocupado, cancelación, horario vuelve a estar disponible, ancho móvil y ausencia de solicitudes a producción/mensajería. BD confirmó exactamente una cita sintética cancelada y cero sesiones.
Inspección adicional manual del navegador QA: selector de dos sucursales, dos servicios, dos profesionales, día cerrado y Continuar deshabilitado.

## Seguimiento
Se inició una corrida aislada del dueño para observar el estado de error y probar Reintentar contra la API real. No se crea otra cita. Usuario autorizó retirar exclusivamente este fixture al terminar. El código del ensayo queda en la rama de revisión; no es código funcional ni se debe rerunear sin nuevo fixture.
