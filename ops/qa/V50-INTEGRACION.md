# V50 — bloque integrado QA (2026-12-25)

Solamente rama desarrollo/team-test y Supabase rtvtfhdwfemyjfqjpnrm. No se modifican main ni DNS, ni se activan correos reales o flags de enlaces limpios.

## Cambios
- Alta y adaptador: si está habilitado media R2, no cargar en logos legacy desde master. El dueño (o administrador con permiso) puede cargar logo/foto tras el alta desde Configuración. Se conserva el flujo legacy cuando el flag está apagado. No ampliar permisos master. Guardados ajenos a imágenes conservan puntero legacy.
- Reserva y cambios: exclusión de doble toque durante la solicitud (no es idempotencia de servidor ante pérdida de red/recarga). Mensajes de correo no afirman un envío no efectuado.
- Worker QA: extraído módulo con gate, ruta limpia, redirección de antiguas ligas de un segmento e independencia de /salud. No se habilita emisión limpia aún.
- Un solo workflow de aceptación y despliegue QA, pruebas de navegador antes de deploy; sin secretos durante prueba. Se preserva contraseña y configuración QA previas.

## Evidencia
- 175 tests Node locales, 175 pass. Sin navegador local disponible: Chromium instalado como wrapper, pero binario ausente. Por ello último paso navegador simulado con SDK mock y datos ficticios se ejecuta en CI, no acceso real al Worker ni a Auth. Si falla, deploy no se ejecuta.
- SQL V50-ACCEPTANCE.sql ejecutado contra QA vacía en BEGIN/ROLLBACK: PASS alta Team y Solo, atribución, reprogramación, cancelación, reportes y restricciones Solo, permisos separados, revocación, metadata media y separación de negocios. No escribe objetos reales R2. V47 ya probó transporte real, todavía falta subida desde sesión real.
- Estado QA antes de prueba: cero usuarios, masters, negocios, citas. No crear master real por SQL ni ampliar permisos. Siguiente acción humana imprescindible: crear cuenta QA master con contraseña privada desde Auth → Users y confirmar correo elegido; registrar ese email en allowlist QA. Luego prueba móvil alta con correo autorizado. Verificar Site URL y redirect URLs en QA antes de activar correo de Auth; Brevo/Resend deshabilitados en V49. Google Drive pendiente de computadora. No pasar a producción mientras estén pendientes.

## Resultado CI V50
Commit e65b1af9ea82899dc9f07c1e49aa754b092ac642, run 51757995231 / job 160006248612 SUCCESS. Aceptación navegador simulado aprobada en barbería, salón y uñas: reserva, doble toque, aviso de correo no enviado, reprogramación, cancelación y compresión de imagen en Chromium. Test Worker: gate, rutas antigua y limpia, Salud reservada. Build y Auth QA preflight PASS; deploy Worker QA PASS. HTTP externo real de runner sigue dando 403 (raíz y asset), no se afirma validación real del navegador. QA master sigue pendiente; no exigir nuevos tokens. Producción no modificada.
