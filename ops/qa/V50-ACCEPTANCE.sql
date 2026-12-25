-- ONLY empty QA project rtvtfhdwfemyjfqjpnrm. All identities and data roll back.
begin;
do $$ begin
 if exists(select 1 from auth.users) or exists(select 1 from public.businesses) then raise exception 'QA not empty';end if;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
('50000000-0000-4000-8000-000000000001','v50-master@example.invalid',now()),
('50000000-0000-4000-8000-000000000002','v50-owner@example.invalid',now()),
('50000000-0000-4000-8000-000000000003','v50-admin@example.invalid',now());
insert into public.platform_masters(email) values('v50-master@example.invalid');
insert into public.alta_clientes(user_id,email,master_id,confirmed_at) values('50000000-0000-4000-8000-000000000002','v50-owner@example.invalid','50000000-0000-4000-8000-000000000001',now());
set local role authenticated;
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000001';
select set_config('temporu.v50_payload',jsonb_build_object('ownerId','50000000-0000-4000-8000-000000000002','name','QA V50','slug','qa-v50-team','giroId','salon','plan','barberia','hours',(select jsonb_agg(jsonb_build_object('dow',n,'closed',false,'open','09:00','close','18:00')) from generate_series(0,6)n),'services',jsonb_build_array(jsonb_build_object('name','Servicio QA','durationMin',30,'price',250)),'staff',jsonb_build_array(jsonb_build_object('name','Profesional','ownerProfile',true)))::text,true);
select set_config('temporu.v50_team',public.team_create_business(current_setting('temporu.v50_payload')::jsonb)::text,true);
select set_config('temporu.v50_solo',public.team_create_business(current_setting('temporu.v50_payload')::jsonb||jsonb_build_object('slug','qa-v50-solo','plan','solo'))::text,true);
reset role;
select set_config('temporu.v50_service',(select id::text from public.services where business_id=current_setting('temporu.v50_team')::uuid),true);
select set_config('temporu.v50_staff',(select id::text from public.staff where business_id=current_setting('temporu.v50_team')::uuid),true);
-- No real admin account or onboarding invitation: simulate an accepted QA member to test permissions.
insert into public.business_members(business_id,user_id,role) values(current_setting('temporu.v50_team')::uuid,'50000000-0000-4000-8000-000000000003','admin');
set local role anon;
set local request.jwt.claim.sub='';
do $$
declare d date:=(now() at time zone 'America/Mexico_City')::date+3;j jsonb;k jsonb;sid uuid:=current_setting('temporu.v50_service')::uuid;st text:=current_setting('temporu.v50_staff');
begin
 j:=public.public_book_attributed('qa-v50-team',sid,st,d,'10:00','PRIVATE_V50','0000000000','v50-client@example.invalid','instagram');
 if j->>'status'<>'confirmada' or j?'booking_origin' or j?'client_email' then raise exception 'FAIL booking projection';end if;
 k:=public.public_reschedule(j->>'code',d,'11:00');
 if k->>'code'<>j->>'code' or k->>'start'<>'11:00' then raise exception 'FAIL reschedule';end if;
 j:=public.public_book('qa-v50-team',sid,st,d,'10:00','Canceled QA','0000000001',null);
 if public.public_cancel(j->>'code')->>'status'<>'cancelada' then raise exception 'FAIL cancel';end if;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.appointments where business_id=current_setting('temporu.v50_team')::uuid and whatsapp='0000000000' and booking_origin='instagram' and start_min=660) then raise exception 'FAIL stored origin';end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000002';
do $$
declare b uuid:=current_setting('temporu.v50_team')::uuid; s uuid:=current_setting('temporu.v50_solo')::uuid;d date:=(now() at time zone 'America/Mexico_City')::date+3;j jsonb;
begin
 j:=public.team_booking_statistics(b,'custom',d,d);
 if j->>'count'<>'1' or j->>'value'<>'250' or j->>'cancelled'<>'1' or j::text like '%PRIVATE_V50%' or j->'origins'->0->>'id'<>'instagram' then raise exception 'FAIL stats';end if;
 j:=public.team_booking_statistics(s,'today');
 if j?'origins' or j?'staff' then raise exception 'FAIL Solo detail';end if;
end $$;
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000003';
do $$ begin
 begin perform public.team_booking_statistics(current_setting('temporu.v50_team')::uuid,'today');raise exception 'FAIL ungranted admin';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into temporu_team_private.admin_permissions(business_id,user_id,permission) values(current_setting('temporu.v50_team')::uuid,'50000000-0000-4000-8000-000000000003','finance.reports'),(current_setting('temporu.v50_team')::uuid,'50000000-0000-4000-8000-000000000003','business.brand');
set local role authenticated;
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000003';
do $$
declare d date:=(now() at time zone 'America/Mexico_City')::date+3;b uuid:=current_setting('temporu.v50_team')::uuid;j jsonb;
begin
 j:=public.team_booking_statistics(b,'custom',d,d);
 if j->>'value'<>'250' or j::text like '%PRIVATE_V50%' then raise exception 'FAIL admin stats';end if;
 begin perform public.team_finance_lines(b,d,d,null,50);raise exception 'FAIL segregated finance';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- SQL metadata contract only: no object is written in this transaction.
do $$
declare b uuid:=current_setting('temporu.v50_team')::uuid;s uuid:=current_setting('temporu.v50_solo')::uuid;owner_id uuid:='50000000-0000-4000-8000-000000000002';admin_id uuid:='50000000-0000-4000-8000-000000000003';v uuid;k uuid;
begin
 v:=public.business_media_begin(b,owner_id,'logo',null);
 perform public.business_media_finish(b,owner_id,'logo',v,repeat('a',64),220,32,32);
 if public.business_media_public(b)->'logo'->>'version'<>v::text or public.business_media_public(s)->'logo' is not null then raise exception 'FAIL media isolation';end if;
 k:=public.business_media_begin(b,admin_id,'local',null);
 delete from temporu_team_private.admin_permissions where business_id=b and user_id=admin_id;
 begin perform public.business_media_finish(b,admin_id,'local',k,repeat('b',64),220,32,32);raise exception 'FAIL revoked media';exception when insufficient_privilege then null;end;
 perform public.business_media_remove(b,owner_id,'logo',v);
 if public.business_media_public(b)->'logo'->>'version' is not null then raise exception 'FAIL removal';end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000003';
do $$ begin
 begin perform public.team_booking_statistics(current_setting('temporu.v50_team')::uuid,'today');raise exception 'FAIL revoked reports';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'PASS integrated QA: Team/Solo, attributed booking, reschedule/cancel, financial aggregate, independent permissions, revoked access, media metadata and tenant isolation' result;
rollback;
