# V53 — una sola autenticación para QA

Memo autorizó explícitamente retirar la contraseña HTTP Basic del Worker de pruebas para reproducir el flujo real desde iPhone. No modifica producción, DNS, R2, permisos de base de datos ni autenticación Supabase. Las páginas HTML/JS de alta y agenda son shells estáticos; los usuarios deben identificarse con su cuenta y cada operación sigue su autorización de negocio/rol. El Worker conserva host fijo QA, GET/HEAD únicamente, noindex y no-store. No se eliminó ni se rotó ninguna credencial existente; la contraseña anterior queda sin uso en el despliegue. El secreto de despliegue sigue siendo necesario.

Próxima prueba móvil: entrar a /alta/ con la cuenta master normal, registrar Shamala y abrir la reserva en incógnito. La cuenta de prueba anterior se eliminó de QA (incluida su liga) para permitir repetir el flujo. La configuración de redirección de correo de Supabase sigue pendiente.
