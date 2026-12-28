BEGIN;
do $$
declare b uuid; st uuid; svc uuid; d date;m int;du int;mi int;sl text; f jsonb; id1 uuid:=gen_random_uuid(); id2 uuid:=gen_random_uuid();
begin
select bx.id,s.id,v.id,v.duration_min,h.d,h.m,a.slug into b,st,svc,du,d,m,sl
from public.businesses bx join public.staff s on s.business_id=bx.id and s.active join public.services v on v.business_id=bx.id and v.active
join temporu_team_private.booking_aliases a on a.business_id=bx.id 
cross join lateral (select x::date d,g m from generate_series(public.city_today()+1,public.city_today()+5,interval '1 day') x cross join generate_series(480,1140,15) g where public.slot_free(bx.id,s.id,x::date,g,v.duration_min,null) limit 1) h
where bx.plan='barberia' and bx.plan_status='activo' limit 1;
if b is null then raise exception 'Fixture not found';end if;
begin perform public.public_book(sl,svc,st::text,d,lpad((m/60)::text,2,'0')||':'||lpad((m%60)::text,2,'0'),'Fixture','0000000000',null);raise exception 'PUBLIC MISSING EMAIL ACCEPTED';exception when others then if sqlerrm not like '%correo%' then raise;end if;end;
begin insert into public.appointments(id,business_id,code,client_name,whatsapp,client_email,staff_id,service_id,service_name,date,start_min,end_min,duration_min,source) values(id1,b,public.make_code(),'Fixture','',null,st,svc,'Fixture',d,m,m+du,du,'local');raise exception 'MISSING CONTACT ACCEPTED';exception when others then if sqlerrm not like '%WhatsApp%' then raise;end if;end;
f:=public.public_book(sl,svc,st::text,d,lpad((m/60)::text,2,'0')||':'||lpad((m%60)::text,2,'0'),'Fixture','0000000000','qa-fixture@example.invalid');
if not exists(select 1 from public.appointments where id=(f->>'id')::uuid and client_email='qa-fixture@example.invalid' and whatsapp='0000000000') then raise exception 'Missing stored contact';end if;
select g into mi from generate_series(480,1140,15) g where public.slot_free(b,st,public.city_today(),g,du,null) and not public.slot_is_past(public.city_today(),g) limit 1;
if mi is null then raise exception 'Today fixture missing';end if;
insert into public.appointments(id,business_id,code,client_name,whatsapp,client_email,staff_id,service_id,service_name,date,start_min,end_min,duration_min,source) values(id2,b,public.make_code(),'Cliente sin cita','',null,st,svc,'Fixture',public.city_today(),mi,mi+du,du,'sincita');
if not exists(select 1 from public.appointments where id=id2 and client_email is null and whatsapp='' and source='sincita') then raise exception 'Walk-in exception failed';end if;
if exists(select 1 from temporu_team_private.appointment_mail_outbox where appointment_id in((f->>'id')::uuid,id2)) then raise exception 'Unexpected outgoing mail';end if;
end $$;
select 'PASS: public missing email rejected; direct missing phone rejected; valid public booking; walk-in exception; no outgoing mail' as result;
ROLLBACK;
BEGIN;
do $$
declare b uuid; own uuid; st uuid; svc uuid; d date;m int;du int; n date;mi int;slug text; f jsonb; id1 uuid:=gen_random_uuid(); id2 uuid:=gen_random_uuid(); v bool;
begin
select bx.id,mem.user_id,s.id,v.id,v.duration_min,h.d,h.m,a.slug into b,own,st,svc,du,d,m,slug
from public.businesses bx join public.business_members mem on mem.business_id=bx.id and mem.role='owner' and mem.suspended_at is null
join public.staff s on s.business_id=bx.id and s.active join public.services v on v.business_id=bx.id and v.active
join temporu_team_private.booking_aliases a on a.business_id=bx.id 
cross join lateral (select x::date d,g m from generate_series(public.city_today()+1,public.city_today()+5,interval '1 day') x cross join generate_series(480,1140,15) g where public.slot_free(bx.id,s.id,x::date,g,v.duration_min,null) limit 1) h
where bx.plan='barberia' and bx.plan_status='activo' limit 1;
if b is null then raise exception 'Fixture not found';end if;
select m.user_id into own from public.business_members m where m.business_id<>b and not exists(select 1 from public.business_members n where n.business_id=b and n.user_id=m.user_id) and not exists(select 1 from temporu_team_private.admin_permissions p where p.business_id=b and p.user_id=m.user_id) limit 1;
 if own is null then raise exception 'No isolated fixture user';end if;
 insert into public.business_members(business_id,user_id,role) values(b,own,'admin');
 insert into temporu_team_private.admin_permissions(business_id,user_id,permission) select b,own,p from unnest(array['agenda.view','agenda.manage','clients.manage']) p on conflict (business_id,user_id,permission) do nothing;
 perform set_config('request.jwt.claim.sub',own::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
begin perform public.team_admin_book_contact(b,id1,null,'Fixture','0000000000',svc,st,d,m,'local',null);raise exception 'MISSING EMAIL ACCEPTED';exception when others then if sqlerrm not like '%correo%' then raise;end if;end;
begin perform public.team_admin_book_contact(b,id1,null,'Fixture','',svc,st,d,m,'local','qa-fixture@example.invalid');raise exception 'MISSING PHONE ACCEPTED';exception when others then if sqlerrm not like '%WhatsApp%' then raise;end if;end;
begin perform public.public_book(slug,svc,st::text,d,lpad((m/60)::text,2,'0')||':'||lpad((m%60)::text,2,'0'),'Fixture','0000000000',null);raise exception 'PUBLIC MISSING EMAIL ACCEPTED';exception when others then if sqlerrm not like '%correo%' then raise;end if;end;
f:=public.team_admin_book_contact(b,id1,null,'Fixture','0000000000',svc,st,d,m,'local','qa-fixture@example.invalid');
if not exists(select 1 from public.appointments where id=id1 and client_email='qa-fixture@example.invalid' and whatsapp='0000000000') then raise exception 'Missing stored contact';end if;
select g into mi from generate_series(480,1140,15) g where public.slot_free(b,st,public.city_today(),g,du,null) and not public.slot_is_past(public.city_today(),g) limit 1;
if mi is null then raise exception 'Today fixture missing';end if;
f:=public.team_admin_book_contact(b,id2,null,'','',svc,st,public.city_today(),mi,'sincita',null);
if not exists(select 1 from public.appointments where id=id2 and client_email is null and whatsapp='' and source='sincita' and client_name='Cliente sin cita') then raise exception 'Walk-in exception failed';end if;
if exists(select 1 from temporu_team_private.appointment_mail_outbox where appointment_id in(id1,id2)) then raise exception 'Unexpected outgoing mail';end if;
end $$;
select 'PASS: scheduled contacts required; stored email; walk-in without contact; no outbound mail' as result;
ROLLBACK;