-- Dedicated QA only. Real Postgres roles, synthetic identities, no email or external calls.
-- All writes are made inside a transaction that is rolled back.
begin;
do $test$
declare
 b uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); own uuid:=gen_random_uuid();
 mgr uuid:=gen_random_uuid(); adm uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 loc uuid; s1 uuid; s2 uuid; p1 uuid; p2 uuid; a1 uuid; a2 uuid; a3 uuid;
 slug text:='qa-'||left(replace(b::text,'-',''),18);
 other_slug text:='qa-'||left(replace(other::text,'-',''),18);
 d date:=public.city_today()+2; hours jsonb; j jsonb; ts timestamptz;
begin
 select jsonb_agg(jsonb_build_object('dow',n,'open','09:00','close','18:00','closed',false)) into hours from generate_series(0,6)n;
 insert into auth.users(id,email,email_confirmed_at) values
 (own,own||'@example.invalid',now()),(mgr,mgr||'@example.invalid',now()),
 (adm,adm||'@example.invalid',now()),(outsider,outsider||'@example.invalid',now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan,plan_status)
 values(b,slug,'QA lifecycle','salon',hours,'pro','activo'),(other,other_slug,'QA unrelated','salon',hours,'pro','activo');
 insert into public.business_members(business_id,user_id,role) values(b,own,'owner'),(other,outsider,'owner');
 perform public.pro_activate(b,2::smallint);
 perform public.pro_activate(other,2::smallint);
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 if current_user<>'authenticated' then raise exception 'role not enforced';end if;
 loc:=public.pro_create_location(b,'Centro','centro','','',null);
 perform public.pro_access_by_email(b,mgr||'@example.invalid',null,1::smallint,array['appointments','statistics']);
 perform public.pro_access_by_email(b,adm||'@example.invalid',loc,1::smallint,array['appointments','statistics','export']);
 reset role;
 insert into public.services(business_id,name,duration_min,price_mxn) values(b,'QA principal',30,250) returning id into s1;
 insert into public.services(business_id,name,duration_min,price_mxn) values(loc,'QA centro',30,350) returning id into s2;
 insert into public.staff(business_id,name) values(b,'QA profesional principal') returning id into p1;
 insert into public.staff(business_id,name) values(loc,'QA profesional centro') returning id into p2;
 -- Anonymous booking at two independent locations, exact public permissions and no customer PII leakage.
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 if current_user<>'anon' then raise exception 'role not enforced';end if;
 if (select count(*) from public.pro_public_locations(slug))<>2 then raise exception 'brand public selector';end if;
 begin perform public.pro_scope();raise exception 'anon accessed role scope';exception when insufficient_privilege then null;end;
 begin perform public.pro_dashboard(b,d,d,null,false);raise exception 'anon accessed report';exception when insufficient_privilege then null;end;
 j:=public.public_book_attributed(slug,s1,p1::text,d,'10:00','QA fixture','0000000001',null,'instagram');
 a1:=(j->>'id')::uuid;
 if j->>'status'<>'confirmada' or (j->>'price')::int<>250 or j ? 'whatsapp' or j ? 'client_email' then raise exception 'public booking projection principal';end if;
 j:=public.public_book_attributed(slug||'-centro',s2,p2::text,d,'10:00','QA fixture','0000000001',null,'whatsapp');
 a2:=(j->>'id')::uuid;
 if a1=a2 or (j->>'price')::int<>350 then raise exception 'public booking separation';end if;
 begin perform public.public_book(slug||'-centro',s1,p2::text,d,'11:00','QA fixture','0000000001',null);raise exception 'cross location service accepted';
 exception when raise_exception then if sqlerrm<>'Ese servicio ya no está disponible.' then raise;end if;end;
 begin perform public.public_book(slug||'-centro',s2,p1::text,d,'11:00','QA fixture','0000000001',null);raise exception 'cross location staff accepted';
 exception when raise_exception then if sqlerrm<>'Ese horario acaba de ocuparse. Elige otro.' then raise;end if;end;
 begin perform public.public_book(slug||'-centro',s2,p2::text,d,'10:00','QA fixture','0000000002',null);raise exception 'double booked';
 exception when raise_exception then if sqlerrm<>'Ese horario acaba de ocuparse. Elige otro.' then raise;end if;end;
 reset role;
 if (select count(*) from public.clients where business_id in(b,loc) and whatsapp='0000000001')<>2 then raise exception 'client separation';end if;
 if (select booking_origin from public.appointments where id=a1)<>'instagram' or (select booking_origin from public.appointments where id=a2)<>'whatsapp' then raise exception 'attribution';end if;
 select updated_at into ts from public.appointments where id=a2;
 -- Owner dashboard includes both locations and finance. Manager cannot see finance or export.
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 j:=public.pro_dashboard(b,d,d,null,true);
 if (select sum((v->>'value')::int) from jsonb_array_elements(j->'locations')v)<>600 or jsonb_array_length(j->'locations')<>2 then raise exception 'owner totals';end if;
 perform set_config('request.jwt.claim.sub',mgr::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',mgr,'role','authenticated','aal','aal1')::text,true);
 j:=public.pro_dashboard(b,d,d,null,false);
 if jsonb_array_length(j->'locations')<>2 or j::text ~ '"(value|previous_value|client_name|whatsapp)"' or (j->>'finance')::boolean then raise exception 'manager financial/PII disclosure';end if;
 begin perform public.pro_dashboard(b,d,d,null,true);raise exception 'manager export';exception when insufficient_privilege then null;end;
 begin perform public.pro_dashboard(other,d,d,null,false);raise exception 'other brand';exception when insufficient_privilege then null;end;
 begin perform public.pro_set_access(b,outsider,null,1::smallint,array['finance']);raise exception 'manager elevation';exception when insufficient_privilege then null;end;
 -- Local admin can manage only its own appointments, not the root or unrelated brand.
 perform set_config('request.jwt.claim.sub',adm::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated','aal','aal1')::text,true);
 j:=public.team_admin_agenda(loc,d,d);
 if jsonb_array_length(j->'appointments')<>1 or j::text ~ '"(price_mxn|confirmed_booking_value_mxn)"' then raise exception 'local agenda';end if;
 j:=public.pro_dashboard(b,d,d,loc,true);
 if jsonb_array_length(j->'locations')<>1 or j::text ~ '"(value|previous_value)"' then raise exception 'local export';end if;
 begin perform public.team_admin_agenda(b,d,d);raise exception 'local root read';exception when insufficient_privilege then null;end;
 begin perform public.team_admin_cancel(b,a1,ts);raise exception 'local root mutation';exception when insufficient_privilege then null;end;
 begin perform public.team_admin_cancel(loc,a1,ts);raise exception 'cross appointment mutation';exception when sqlstate '40001' then if sqlerrm<>'La cita cambió o no está disponible.' then raise;end if;end;
 j:=public.team_admin_cancel(loc,a2,ts);
 if j->>'status'<>'cancelada' then raise exception 'local cancellation';end if;
 -- Raw private tables and unrelated appointment rows must be inaccessible.
 begin perform 1 from temporu_pro.assignments where brand_id=b;raise exception 'private table read';exception when insufficient_privilege then null;end;
 begin
  if exists(select from public.appointments where id=a1) then raise exception 'raw cross-scope appointments';end if;
 exception when insufficient_privilege then null;end;
 reset role;
 -- Cancelled slot is bookable again only at the correct location.
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 j:=public.public_book(slug||'-centro',s2,p2::text,d,'10:00','QA fixture','0000000002',null);
 a3:=(j->>'id')::uuid;
 if a3 in(a1,a2) or j->>'status'<>'confirmada' then raise exception 'slot reuse';end if;
 reset role;
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 perform public.pro_set_access(b,adm,loc,1::smallint,null);
 perform set_config('request.jwt.claim.sub',adm::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated','aal','aal1')::text,true);
 if exists(select from public.pro_scope()) then raise exception 'revocation scope';end if;
 begin perform public.team_admin_agenda(loc,d,d);raise exception 'revoked agenda';exception when insufficient_privilege then null;end;
 reset role;
 update public.businesses set plan_status='consulta' where id=b;
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 if exists(select from public.pro_public_locations(slug)) then raise exception 'paused public selector';end if;
 begin perform public.public_book(slug||'-centro',s2,p2::text,d,'12:00','QA fixture','0000000003',null);raise exception 'paused booking';
 exception when raise_exception then if sqlerrm<>'Este negocio no está tomando citas en este momento.' then raise;end if;end;
 reset role;
 if (select count(*) from public.appointments where business_id in(b,loc))<>3 then raise exception 'unexpected mutation';end if;
end $test$;
select 'ok' as pro_real_role_lifecycle_fixture;
rollback;