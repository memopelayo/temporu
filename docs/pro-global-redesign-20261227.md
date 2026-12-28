# Temporu Pro — rediseño de perfiles globales (27 dic 2026)

Decisiones aprobadas por Guillermo: conservar la identidad y componentes vigentes de Solo/Team (Bosque & Coral), gerente general con azul acero #2C4E70 sobre #E8EFF6, dueño con grafito #292D32 y platino #C2C9D1 sobre gris 15% #D9D9D9. Gerente inicia en Sucursales (organigrama, Estadísticas, Alertas, Equipo, Gestión). Dueño inicia en Estadísticas (Sucursales/edificio, Estadísticas, Alertas, Mi empresa). Personal y administradores/permisos separados dentro de Mi empresa. Se reutilizan las agendas y gestores locales sin alterar permisos servidor.

- Resumen del dueño: indicador financiero autorizado y variación del mismo importe; para usuarios sin importes, citas y variación de citas. Cancelaciones como proporción de confirmadas + canceladas; barras de participación con denominador total; orden coherente con la métrica. Sin gráfica de un único mes; los datos reservados no se etiquetan como cobro.
- Gerente: ocupación de hoy ponderada por minutos disponibles, detalle por sucursal, estadísticas por periodo, accesos operativos autorizados a equipo, horarios y servicios. Importes sólo si el RPC los autoriza.
- Alertas calculadas de datos vigentes (no se implementa un servicio de notificaciones nuevo). Exportación en subpágina de Estadísticas y configuración de accesos sólo en Mi empresa.
- No se cambian tablas, RPC, Edge Functions, credenciales ni datos de demostración. No se fusiona main, ni se publica Pro en producción.
- QA: revisión del candidato en desarrollo/pro; publicación requiere el marcador de despliegue dedicado.
