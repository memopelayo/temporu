# QA — bloque 3, primera entrega

- El operador puede salir de un alta que espera confirmación y retomarla por correo desde el panel. El servidor ya conserva la cuenta; no se guarda contraseña en navegador ni se cambia el OTP actual.
- RPC de lectura `installer_work_queue`: solo master autenticado, limitado a sus propias altas y negocios. Estado real de Auth; más de 48h desde alta, 7 días sin primera cita, 14 días sin nuevas citas (excluye ejemplos). Indicadores de planes y vencimientos consultados en vivo; no implica pagos cobrados. No crea jobs todavía.
- Cuenta de negocio existente con contraseña pendiente: reenviar acceso, no abrir wizard duplicado.
- Pendiente: invitación por enlace exclusivamente en el teléfono del cliente (sin dictar código), alta inicial Pro, registro de pagos/suscripciones comunes, jobs persistentes, retiro del borrado masivo, auditoría, métricas y aceptación visual/correo. No tocar producción.
