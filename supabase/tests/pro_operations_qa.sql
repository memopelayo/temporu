begin;
do $test$
declare brand uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); mgr uuid:=gen_random_uuid(); adm uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); loc uuid; aid uuid; tm timestamptz; j jsonb; d date:=public.city_today()+2; fixture_slug text:='qa-'||left(replace(brand::text,'-',''),18);
begin
 insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(mgr,mgr||'@example.invalid',now()),(adm,adm||'@example.invalid',now()),(outsider,outsider||'@example.invalid',now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan) select brand,fixture_slug,'Fixture Pro 5',b.giro_id,b.hours,'pro' from public.businesses b limit 1;
 insert into public.business_members(business_id,user_id,role) values(brand,own,'owner');
 perform public.pro_activate(brand,2::smallint);
 perform set_config('request.jwt.claim.sub',own::text,true);
 loc:=public.pro_create_location(brand,'Centro','centro','','',null);
 perform public.pro_access_by_email(brand,mgr||'@example.invalid',null,1::smallint,array['appointments','statistics']);
 perform public.pro_access_by_email(brand,adm||'@example.invalid',loc,1::smallint,array['appointments','staff','catalog']);
 if (select count(*) from public.pro_list_access(brand))<>2 then raise exception 'listado de permisos'; end if;
 begin
  perform public.pro_set_access(brand,mgr,null,1::smallint,array['finance']);
  raise exception 'finance grant without MFA';
 exception when insufficient_privilege then null; end;
 insert into public.appointments(business_id,code,client_name,service_name,date,start_min,end_min,duration_min,price_mxn,status)
 values(loc,public.make_code(),'QA','Corte',d,600,630,30,350,'confirmada') returning id,updated_at into aid,tm;
 perform set_config('request.jwt.claim.sub',adm::text,true);
 j:=public.team_admin_agenda(loc,d,d);
 if jsonb_array_length(j->'appointments')<>1 or j::text ~ '"(price_mxn|confirmed_booking_value_mxn)"' then raise exception 'agenda local / finance leak'; end if;
 if (select count(*) from public.pro_my_locations())<>1 then raise exception 'scope local'; end if;
 if not temporu_team_private.has_permission(loc,'prices.manage') or temporu_team_private.has_permission(loc,'finance.income') then raise exception 'permission mapping'; end if;
 begin
  perform public.team_admin_agenda(brand,d,d); raise exception 'cross local';
 exception when insufficient_privilege then null; end;
 begin
  perform public.team_admin_cancel(brand,aid,tm); raise exception 'cross local mutation';
 exception when insufficient_privilege then null; end;
 j:=public.team_admin_cancel(loc,aid,tm);
 if j->>'status'<>'cancelada' then raise exception 'cancel failed'; end if;
 perform public.team_admin_save_staff(loc,null,null,'QA staff','QA',null);
 begin
  perform public.pro_list_access(brand); -- deliberately returns an empty set
  if exists(select from public.pro_list_access(brand)) then raise exception 'grant disclosure'; end if;
  perform public.pro_set_access(brand,outsider,null,1::smallint,array['appointments']); raise exception 'delegated elevation';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',mgr::text,true);
 if (select count(*) from public.pro_my_locations())<>2 then raise exception 'scope general'; end if;
 if not temporu_team_private.has_permission(brand,'agenda.view') or temporu_team_private.has_permission(loc,'professionals.manage') then raise exception 'manager permission'; end if;
 perform set_config('request.jwt.claim.sub',own::text,true);
 begin
  insert into public.business_members(business_id,user_id,role) values(loc,outsider,'admin');
  raise exception 'legacy admin guard absent';
 exception when raise_exception then if sqlerrm<>'Usa los permisos Pro para asignar administradores' then raise; end if; end;
 perform public.pro_set_access(brand,adm,loc,1::smallint,null);
 perform set_config('request.jwt.claim.sub',adm::text,true);
 if exists(select from public.pro_scope()) or temporu_team_private.has_permission(loc,'agenda.view') then raise exception 'revoke'; end if;
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform public.pro_set_capacity(brand,3::smallint);
 update public.businesses set plan_status='consulta' where id=brand;
 if (select plan_status from public.businesses where id=loc)<>'consulta' then raise exception 'plan propagation'; end if;
 update public.businesses set plan_status='activo',plan_expires_at=null where id=loc;
 if (select plan_status from public.businesses where id=loc)<>'consulta' then raise exception 'child plan override'; end if;
 if exists(select from public.pro_public_locations(fixture_slug)) then raise exception 'inactive public selector'; end if;
 perform set_config('request.jwt.claim.sub',mgr::text,true);
 if exists(select from public.pro_scope()) or temporu_team_private.has_permission(loc,'agenda.view') then raise exception 'suspension'; end if;
 update public.businesses set plan_status='activo',plan_expires_at=public.city_today()-1 where id=brand;
 if exists(select from public.pro_scope()) then raise exception 'expiry'; end if;
 update public.businesses set plan_expires_at=public.city_today()+30 where id=brand;
 if (select count(*) from public.pro_scope())<>2 then raise exception 'renewal'; end if;
 begin
  update public.business_members set suspended_at=now() where business_id=brand and user_id=own; raise exception 'owner transfer not guarded';
 exception when raise_exception then if sqlerrm<>'Transferencia Pro requiere procedimiento controlado' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if exists(select from public.pro_my_locations()) or temporu_team_private.has_permission(loc,'agenda.view') then raise exception 'outsider'; end if;
 if has_table_privilege('authenticated','temporu_pro.assignments','SELECT') or has_function_privilege('anon','public.pro_my_locations()','EXECUTE') or has_function_privilege('authenticated','public.pro_set_capacity(uuid,smallint)','EXECUTE') then raise exception 'ACL'; end if;
end $test$;
select 'ok' as pro_operations_fixture;
rollback;