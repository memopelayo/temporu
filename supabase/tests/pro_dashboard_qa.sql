begin;
do $test$
declare brand uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); manager uuid:=gen_random_uuid(); admin uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); loc uuid; fixture_slug text:='qa-'||left(replace(brand::text,'-',''),18); report jsonb; day date:=(now() at time zone 'America/Mexico_City')::date; 
begin
 insert into auth.users(id) values(own),(manager),(admin),(outsider);
 insert into public.businesses(id,slug,name,giro_id,hours,plan) select brand,fixture_slug,'Fixture Pro',b.giro_id,b.hours,'pro' from public.businesses b limit 1;
 insert into public.business_members(business_id,user_id,role) values(brand,own,'owner');
 perform public.pro_activate(brand,2::smallint);
 perform set_config('request.jwt.claim.sub',own::text,true);
 loc:=public.pro_create_location(brand,'Centro','centro','','',null);
 insert into public.appointments(business_id,code,client_name,service_name,date,start_min,end_min,duration_min,price_mxn,status)
 values(brand,gen_random_uuid()::text,'Anónimo','Corte',day,600,630,30,250,'confirmada'),
 (loc,gen_random_uuid()::text,'Anónimo','Corte',day,600,630,30,350,'confirmada'),
 (loc,gen_random_uuid()::text,'Anónimo','Corte',day,630,660,30,800,'cancelada');
 perform public.pro_set_access(brand,manager,null,1::smallint,array['statistics']);
 perform public.pro_set_access(brand,admin,loc,1::smallint,array['statistics','export']);
 report:=public.pro_dashboard(brand,day,day);
 if jsonb_array_length(report->'locations')<>2 or (select sum((x->>'value')::int) from jsonb_array_elements(report->'locations') x)<>600 then raise exception 'totales del dueño'; end if;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 report:=public.pro_dashboard(brand,day,day);
 if jsonb_array_length(report->'locations')<>2 or report::text ~ '"(value|previous_value)"' or (report->>'finance')::boolean then raise exception 'fuga económica'; end if;
 begin
 perform public.pro_dashboard(brand,day,day,null,true);
 raise exception 'exportación no limitada';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',admin::text,true);
 report:=public.pro_dashboard(brand,day,day,loc,true);
 if jsonb_array_length(report->'locations')<>1 or (report->'locations'->0->>'confirmed')::int<>1 or (report->'locations'->0->>'cancelled')::int<>1 or report::text ~ '"(value|previous_value)"' then raise exception 'alcance local'; end if;
 begin
 perform public.pro_dashboard(brand,day,day,brand);
 raise exception 'acceso fuera de sucursal';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 begin
 perform public.pro_dashboard(brand,day,day);
 raise exception 'acceso externo';
 exception when insufficient_privilege then null; end;
end $test$;
select 'ok' as pro_dashboard_fixture;
rollback;