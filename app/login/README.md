# Temporu Login compartido — integración QA

Mantiene los recursos aprobados de Grok: tres paletas, lockups oficiales, 21 poses WebP, tipografías OFL, controller de mascota. PNG originales de los logos incluidos. No se publican GIF, videos, muestrario ni simuladores.

- /app/login/ se abre desde el promptAuth compartido de /app/ y /alta/, o /app/admin/.
- El retorno se limita a rutas de la app del mismo origen. Las ligas profundas preservan query; el flujo Pro de invitación sigue procesándose antes de promptAuth.
- Se autentica con el adaptador Supabase existente; no almacena contraseñas, no muestra registro libre ni cambia el alta/OTP. Recuperación apunta al flujo real /alta/recuperar.html.
- Master solo después de signIn e isMaster() (RPC is_platform_master); el admin vuelve a comprobar permiso. El efecto visual no autoriza nada.
- Salud como tema QA: /app/login/?brand=salud. No se activa un producto clínico ni se abre un registro.
- Passkeys y personalización Master pre-password: no se activan hasta completar backend/configuración y pruebas; no hay controles simulados.
- La versión anterior permanece como fallback explícito ?legacyAuth=1 en las entradas originales.
