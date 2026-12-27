-- Synthetic graph restore rehearsal on QA only; no live records or external backups touched.
-- Deliberate subtransaction rollback simulates absent destination rows; no deletes/truncates.
begin;
do $fixture$
declare b uuid:=gen_random_uuid(); l uuid; own uuid:=gen_random_uuid(); mgr uuid:=gen_random_uuid(); invitee uuid:=gen_random_uuid();
 slug text:='qa-'||left(replace(b::text,'-',''),18); inv uuid; svc uuid; prof uuid; local_svc uuid; local_prof uuid;
 snap jsonb; restored jsonb; cols text; d date:=public.city_today()+2; hours jsonb; j jsonb;
begin
 begin
  select jsonb_agg(jsonb_build_object('dow',n,'open','09:00','close','18:00','closed',false)) into hours from generate_series(0,6)n;
  insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(mgr,mgr||'@example.invalid',now()),(invitee,invitee||'@example.invalid',now());
  insert into public.businesses(id,slug,name,giro_id,hours,plan,plan_status) values(b,slug,'QA restore graph','salon',hours,'pro','activo');
  insert into public.business_members(business_id,user_id,role) values(b,own,'owner');
  perform set_config('request.jwt.claim.sub',own::text,true);
  perform public.pro_commercial_approve(b,public.pro_commercial_preview(b)->>'fingerprint',true);
  perform public.pro_activate(b,2::smallint);
  l:=public.pro_create_location(b,'Centro','centro','','',null);
  perform public.pro_access_by_email(b,mgr||'@example.invalid',null,1::smallint,array['statistics','appointments']);
  inv:=public.pro_create_invite(b,invitee||'@example.invalid',l,1::smallint,array['appointments']);
  perform public.pro_request_invite_delivery(b,inv); -- metadata only; no Edge/mail invoked.
  insert into public.services(business_id,name,duration_min,price_mxn) values(b,'QA main',30,250) returning id into svc;
  insert into public.services(business_id,name,duration_min,price_mxn) values(l,'QA local',30,350) returning id into local_svc;
  insert into public.staff(business_id,name) values(b,'QA main') returning id into prof;
  insert into public.staff(business_id,name) values(l,'QA local') returning id into local_prof;
  insert into public.blocks(business_id,staff_id,kind,block_date,start_min,end_min) values(l,local_prof,'horas',d,720,780);
  perform public.public_book_attributed(slug,svc,prof::text,d,'10:00','QA restore','0000000001',null,'instagram');
  perform public.public_book_attributed(slug||'-centro',local_svc,local_prof::text,d,'10:00','QA restore','0000000001',null,'whatsapp');
  select jsonb_build_object(
 'users',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from auth.users t where id in(own,mgr,invitee)),
 'businesses',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.businesses t where id in(b,l)),
 'members',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.business_members t where business_id in(b,l)),
 'aliases',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_team_private.booking_aliases t where business_id in(b,l)),
 'brands',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.brands t where id=b),
 'locations',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.locations t where brand_id=b),
 'assignments',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.assignments t where brand_id=b),
 'invitations',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.invitations t where brand_id=b),
 'invite_delivery',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.invite_delivery t where brand_id=b),
 'commercial_events',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.commercial_events t where brand_id=b),
 'services',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.services t where business_id in(b,l)),
 'staff',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.staff t where business_id in(b,l)),
 'clients',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.clients t where business_id in(b,l)),
 'appointments',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.appointments t where business_id in(b,l)),
 'blocks',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.blocks t where business_id in(b,l))) into snap;
  if (select count(*) from jsonb_each(snap))<>15 or exists(select from jsonb_each(snap) where jsonb_typeof(value) is distinct from 'array' or jsonb_array_length(value)=0) then raise exception 'missing capture';end if;
  raise exception using errcode='P7777',message='synthetic restore checkpoint';
 exception when sqlstate 'P7777' then null;
 end;
 -- Prove destination absent, then restore synthetic rows in FK order.
 if exists(select from auth.users where id in(own,mgr,invitee)) or exists(select from public.businesses where id in(b,l)) or exists(select from temporu_pro.brands where id=b) then raise exception 'checkpoint failed';end if;
 select string_agg(quote_ident(column_name),',' order by ordinal_position) into cols
 from information_schema.columns where table_schema='auth' and table_name='users' and is_generated='NEVER';
 execute format('insert into auth.users (%s) select %s from jsonb_populate_recordset(null::auth.users,$1)',cols,cols) using snap->'users';
 insert into public.businesses select * from jsonb_populate_recordset(null::public.businesses,snap->'businesses');
 insert into public.business_members select * from jsonb_populate_recordset(null::public.business_members,snap->'members');
 insert into temporu_pro.brands select * from jsonb_populate_recordset(null::temporu_pro.brands,snap->'brands');
 insert into temporu_pro.locations select * from jsonb_populate_recordset(null::temporu_pro.locations,snap->'locations');
 insert into temporu_pro.assignments select * from jsonb_populate_recordset(null::temporu_pro.assignments,snap->'assignments');
 insert into temporu_pro.invitations select * from jsonb_populate_recordset(null::temporu_pro.invitations,snap->'invitations');
 insert into temporu_pro.invite_delivery overriding system value select * from jsonb_populate_recordset(null::temporu_pro.invite_delivery,snap->'invite_delivery');
 insert into temporu_pro.commercial_events select * from jsonb_populate_recordset(null::temporu_pro.commercial_events,snap->'commercial_events');
 insert into public.services select * from jsonb_populate_recordset(null::public.services,snap->'services');
 insert into public.staff select * from jsonb_populate_recordset(null::public.staff,snap->'staff');
 insert into public.clients select * from jsonb_populate_recordset(null::public.clients,snap->'clients');
 insert into public.appointments select * from jsonb_populate_recordset(null::public.appointments,snap->'appointments');
 insert into public.blocks select * from jsonb_populate_recordset(null::public.blocks,snap->'blocks');
 -- Booking aliases are regenerated by the business insert trigger, whose timestamp uses clock_timestamp().
 -- Restore only the captured synthetic alias creation metadata after matching both slug and owning business.
 update temporu_team_private.booking_aliases a set created_at=x.created_at
 from jsonb_populate_recordset(null::temporu_team_private.booking_aliases,snap->'aliases') x
 where a.slug=x.slug and a.business_id=x.business_id and a.business_id in(b,l);
 select jsonb_build_object(
 'users',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from auth.users t where id in(own,mgr,invitee)),
 'businesses',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.businesses t where id in(b,l)),
 'members',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.business_members t where business_id in(b,l)),
 'aliases',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_team_private.booking_aliases t where business_id in(b,l)),
 'brands',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.brands t where id=b),
 'locations',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.locations t where brand_id=b),
 'assignments',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.assignments t where brand_id=b),
 'invitations',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.invitations t where brand_id=b),
 'invite_delivery',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.invite_delivery t where brand_id=b),
 'commercial_events',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from temporu_pro.commercial_events t where brand_id=b),
 'services',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.services t where business_id in(b,l)),
 'staff',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.staff t where business_id in(b,l)),
 'clients',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.clients t where business_id in(b,l)),
 'appointments',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.appointments t where business_id in(b,l)),
 'blocks',(select jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text) from public.blocks t where business_id in(b,l))) into restored;
 if restored is distinct from snap then
  raise exception 'graph mismatch: %',(select string_agg(k,',' order by k) from jsonb_object_keys(snap) k where snap->k is distinct from restored->k);
 end if;
 -- Functional checks after restoration, with real DB roles.
 perform set_config('request.jwt.claim.sub',mgr::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',mgr,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 j:=public.pro_dashboard(b,d,d,null,false);
 if jsonb_array_length(j->'locations')<>2 or (select sum((v->>'confirmed')::int) from jsonb_array_elements(j->'locations')v)<>2 or j::text ~ '"(value|previous_value)"' then raise exception 'restored manager report';end if;
 perform set_config('request.jwt.claim.sub',invitee::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',invitee,'role','authenticated','aal','aal1')::text,true);
 if (select count(*) from public.pro_my_invites())<>1 then raise exception 'restored invite';end if;
 perform public.pro_accept_invite(inv);
 if (select count(*) from public.pro_scope())<>1 then raise exception 'restored local access';end if;
 reset role;
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 if (select count(*) from public.pro_public_locations(slug))<>2 then raise exception 'restored selector';end if;
 begin perform public.public_book(slug||'-centro',local_svc,local_prof::text,d,'10:00','QA restore','0000000002',null);raise exception 'restored double booking';
 exception when raise_exception then if sqlerrm<>'Ese horario acaba de ocuparse. Elige otro.' then raise;end if;end;
 begin perform public.public_book(slug||'-centro',local_svc,local_prof::text,d,'12:00','QA restore','0000000002',null);raise exception 'restored block ignored';
 exception when raise_exception then if sqlerrm<>'Ese horario acaba de ocuparse. Elige otro.' then raise;end if;end;
 reset role;
end $fixture$;
select 'ok' as pro_restore_graph_15_tables;
rollback;