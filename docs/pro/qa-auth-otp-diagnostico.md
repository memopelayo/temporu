# Diagnóstico del OTP de alta — QA, 27 de diciembre de 2026

Estado: **bloqueo abierto, no aprobar publicación de Pro por OTP**.

- QA: el envío por `auth.resend({type:'signup'})` devolvió 200. Los códigos recibidos por el destinatario autorizado se rechazaron usando los tipos de verificación `signup` y `email` (HTTP 403 del proveedor, `otp_expired`). Los códigos se intentaron dentro de su vigencia.
- La plantilla efectiva de confirmación contiene un solo `{{ .Token }}`, no contiene `ConfirmationURL` ni `TokenHash`. No se observaron accesos GET al endpoint de verificación entre los envíos y los intentos. La generación y verificación de un OTP de seis dígitos para una cuenta sintética con la API oficial `admin.generateLink` y `verifyOtp({type:'email'})` sí funcionó; se eliminó esa cuenta.
- Candidato experimental QA `d5592c9`: envío con `signInWithOtp`, `shouldCreateUser:false`, sin alterar la producción. 11 pruebas locales e integración GitHub 52118242016 aprobadas. Petición real POST /otp 200, pero POST /verify 403 `otp_expired`; la cuenta no se confirmó. Se retira el cambio experimental de envío y se mantiene la verificación documentada `email`.
- Se retiraron permisos master temporales tras cada solicitud, se eliminaron las cuentas ficticias y las altas de prueba sin membresías, y el helper temporal se dejó respondiendo 404 con JWT requerido. No se modificó producción, Solo ni Team.

## Siguiente acción

No repetir OTP a ciegas. Correlacionar el correo transaccional de Brevo correspondiente a un intento específico con la emisión en Auth (fecha y mensaje; no guardar ni registrar códigos). Si se necesita instrumentación, diseñar primero un ensayo aislado que no altere la entrega de los demás usuarios de QA: generar un OTP con la API oficial para una identidad ficticia, validar el recorrido de su envío de forma segura y verificar el código mediante Auth sin saltarse controles. No ampliar expiración, no deshabilitar confirmación de correo ni introducir registros públicos. La confirmación real, entrega de enlace de contraseña y recuperación siguen pendientes.
