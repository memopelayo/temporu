-- QA only. Synthetic nonempty Pro logical row roundtrip; no live rows exported or modified.
-- The subtransaction rolls back the 6 Pro tables, keeping fixture FK parents, then restores.
begin;
do $fixture$
declare b uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); mgr uuid:=gen_random_uuid(); invitee uuid:=gen_random_uuid(); inv uuid; slug text:='qa-'||left(replace(b::text,'-',''),18); snap jsonb; restored jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(mgr,mgr||'@example.invalid',now()),(invitee,invitee||'@example.invalid',now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan,plan_status)
 select x.id,x.slug,'Fixture backup Pro',s.giro_id,s.hours,'pro','activo'
 from (select giro_id,hours from public.businesses limit 1) s cross join (values(b,slug),(l,slug||'-centro')) x(id,slug);
 insert into public.business_members(business_id,user_id,role) values(b,own,'owner'),(l,own,'owner');
 perform set_config('request.jwt.claim.sub',own::text,true);
 begin
  perform public.pro_commercial_approve(b,public.pro_commercial_preview(b)->>'fingerprint',true);
  perform public.pro_activate(b,2::smallint);
  perform temporu_pro.link_location(b,l,2::smallint);
  perform public.pro_access_by_email(b,mgr||'@example.invalid',null,1::smallint,array['statistics']);
  inv:=public.pro_create_invite(b,invitee||'@example.invalid',l,1::smallint,array['appointments']);
  perform public.pro_request_invite_delivery(b,inv);
  select jsonb_build_object(
   'brands',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.brands t where id=b),
   'locations',(select jsonb_agg(to_jsonb(t) order by slot) from temporu_pro.locations t where brand_id=b),
   'assignments',(select jsonb_agg(to_jsonb(t) order by user_id) from temporu_pro.assignments t where brand_id=b),
   'invitations',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.invitations t where brand_id=b),
   'invite_delivery',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.invite_delivery t where brand_id=b),
   'commercial_events',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.commercial_events t where brand_id=b)) into snap;
  if exists(select from jsonb_each(snap) where jsonb_typeof(value)<>'array' or jsonb_array_length(value)=0) then raise exception 'empty capture'; end if;
  raise exception using errcode='P7777',message='restore checkpoint';
 exception when sqlstate 'P7777' then null;
 end;
 if exists(select from temporu_pro.brands where id=b) then raise exception 'checkpoint failed';end if;
 insert into temporu_pro.commercial_events select * from jsonb_populate_recordset(null::temporu_pro.commercial_events,snap->'commercial_events');
 insert into temporu_pro.brands select * from jsonb_populate_recordset(null::temporu_pro.brands,snap->'brands');
 insert into temporu_pro.locations select * from jsonb_populate_recordset(null::temporu_pro.locations,snap->'locations');
 insert into temporu_pro.assignments select * from jsonb_populate_recordset(null::temporu_pro.assignments,snap->'assignments');
 insert into temporu_pro.invitations select * from jsonb_populate_recordset(null::temporu_pro.invitations,snap->'invitations');
 insert into temporu_pro.invite_delivery overriding system value select * from jsonb_populate_recordset(null::temporu_pro.invite_delivery,snap->'invite_delivery');
 select jsonb_build_object(
   'brands',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.brands t where id=b),
   'locations',(select jsonb_agg(to_jsonb(t) order by slot) from temporu_pro.locations t where brand_id=b),
   'assignments',(select jsonb_agg(to_jsonb(t) order by user_id) from temporu_pro.assignments t where brand_id=b),
   'invitations',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.invitations t where brand_id=b),
   'invite_delivery',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.invite_delivery t where brand_id=b),
   'commercial_events',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.commercial_events t where brand_id=b)) into restored;
 if restored is distinct from snap then raise exception 'restore mismatch';end if;
 perform set_config('request.jwt.claim.sub',mgr::text,true);
 if (select count(*) from public.pro_scope())<>2 or exists(select from public.pro_scope() where 'finance'=any(permissions)) then raise exception 'restored manager scope';end if;
 perform set_config('request.jwt.claim.sub',invitee::text,true);
 if (select count(*) from public.pro_my_invites())<>1 then raise exception 'restored invite';end if;
 perform public.pro_accept_invite(inv);
 if (select count(*) from public.pro_scope())<>1 then raise exception 'restored invite acceptance';end if;
 if (select count(*) from public.pro_public_locations(slug))<>2 then raise exception 'restored public selector';end if;
end $fixture$;
select 'ok' as pro_restore_roundtrip_6_tables;
rollback;