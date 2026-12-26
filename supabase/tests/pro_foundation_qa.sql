-- Relevo Pro · bloques 1 y 2 · Base: lanzamiento de Solo/Team en main.
-- Migración aplicada en QA rtvtfhdwfemyjfqjpnrm: pro_foundation_v1.
-- Cada local conserva su business_id, catálogo, profesionales, agenda y enlaces.
-- Una marca agrupa esos identificadores. El primer local conserva el ID original.
-- La activación comercial queda a cargo del instalador de confianza. Para una
-- activación futura insertar la marca y enlazar su primer local en una transacción.
-- Para delegar usar pro_set_access con la sesión del dueño. Un permiso financiero
-- requiere TOTP reciente. Para revocar pasar NULL como permisos. La cuenta del profesional
-- no es necesaria. No crear membresías Team para delegados Pro.
-- Siguiente bloque: alta guiada de sucursal y catálogo; usar pro_scope en el
-- servidor, comprobar acción y local antes de cada consulta y cada escritura.
-- Aplicar finance también a columnas, agregaciones y exportaciones económicas.
-- Antes de publicar: revisar suspensión/vencimiento del plan, cambios posteriores
-- de dueño o membresía, probar flujos con sesiones reales y restauración de
-- temporu_pro. No se ha desplegado la interfaz ni habilitado Pro en producción.
-- Prueba transaccional en QA con al menos un negocio para copiar giro/horario.
begin;
do $test$
declare brand uuid:=gen_random_uuid(); loc uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); gm uuid:=gen_random_uuid(); adm uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
begin
insert into auth.users(id) values(own),(gm),(adm),(outsider);
insert into public.businesses(id,slug,name,giro_id,hours,plan,plan_status)
select x, 'qa-'||x::text,'Fixture Pro',b.giro_id,b.hours,'pro','activo'
from (select giro_id,hours from public.businesses limit 1) b cross join unnest(array[brand,loc]) x;
insert into public.business_members(business_id,user_id,role) values(brand,own,'owner'),(loc,own,'owner');
insert into temporu_pro.brands(id) values(brand);
perform temporu_pro.link_location(brand,brand,1::smallint);
perform temporu_pro.link_location(brand,loc,2::smallint);
perform set_config('request.jwt.claim.sub',own::text,true);
if (select count(*) from public.pro_scope() where brand_id=brand)<>2 then raise exception 'owner scope'; end if;
perform public.pro_set_access(brand,gm,null,1::smallint,array['statistics']);
perform public.pro_set_access(brand,adm,loc,1::smallint,array['appointments']);
perform set_config('request.jwt.claim.sub',gm::text,true);
if (select count(*) from public.pro_scope() where brand_id=brand and role_name='general_manager' and permissions=array['statistics'])<>2 then raise exception 'general scope'; end if;
perform set_config('request.jwt.claim.sub',adm::text,true);
if (select count(*) from public.pro_scope())<>1 or not exists(select from public.pro_scope() where local_id=loc and permissions=array['appointments']) then raise exception 'local scope'; end if;
perform set_config('request.jwt.claim.sub',outsider::text,true);
if exists(select from public.pro_scope()) then raise exception 'outsider scope'; end if;
perform set_config('request.jwt.claim.sub',own::text,true);
perform public.pro_set_access(brand,adm,null,1::smallint,null);
perform set_config('request.jwt.claim.sub',adm::text,true);
if exists(select from public.pro_scope()) then raise exception 'revocation'; end if;
if has_schema_privilege('authenticated','temporu_pro','usage') or has_function_privilege('anon','public.pro_scope()','execute') then raise exception 'unexpected privileges'; end if;
end $test$;
select 'ok' as pro_scope_fixture;
rollback;