-- Follow-up to the QA candidate. Common target discovery tolerates projects
-- which have no Pro schema; only an active Pro brand can transfer branches.
create or replace function temporu_team_private.absence_related_locations(p_bid uuid)
returns setof uuid language plpgsql stable security definer set search_path='' as $$
begin
 return next p_bid;
 if to_regnamespace('temporu_pro') is null then return;end if;
 if to_regclass('temporu_pro.locations') is not null and to_regprocedure('temporu_pro.active_brand(uuid)') is not null then
  return query execute 'select m.business_id from temporu_pro.locations l join temporu_pro.locations m on m.brand_id=l.brand_id where l.business_id=$1 and m.business_id<>$1 and temporu_pro.active_brand(l.brand_id)' using p_bid;
 end if;
end $$;
revoke all on function temporu_team_private.absence_related_locations(uuid) from public,anon,authenticated;
create or replace function temporu_team_private.absence_targets(p_bid uuid,p_item uuid)
returns table(bid uuid,sid uuid,svc uuid,dur integer,price integer,bname text,sname text,vname text)
language sql stable security definer set search_path='' as $$
 select b.id,st.id,s.id,case when b.id=a.business_id then a.duration_min else s.duration_min end,
 case when b.id=a.business_id then a.price_mxn else s.price_mxn end,b.name,st.name,s.name
 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 join lateral temporu_team_private.absence_related_locations(a.business_id) l(id) on true
 join public.businesses b on b.id=l.id and (b.id=a.business_id or b.plan='pro')
 join public.services s on s.business_id=b.id and s.active and
  ((b.id=a.business_id and s.id=a.service_id) or (b.id<>a.business_id and lower(trim(s.name))=lower(trim(a.service_name))))
 join public.staff st on st.business_id=b.id and st.active
 where c.business_id=p_bid and i.id=p_item and i.finished_at is null and a.status='confirmada'
 and b.plan_status='activo' and not public.booking_closed(b,public.city_today())
 and (b.plan<>'solo' or st.id=a.staff_id)
$$;
revoke all on function temporu_team_private.absence_targets(uuid,uuid) from public,anon,authenticated;

-- A dispatcher may only claim the exact opaque outbox UUID. It is not a
-- booking ID, and is never returned to a public caller.
create function public.appointment_mail_claim_dispatch(p_dispatch uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r temporu_team_private.appointment_mail_outbox%rowtype; aid uuid;
begin
 select appointment_id into aid from temporu_team_private.appointment_mail_outbox where id=p_dispatch;
 if aid is null or not pg_try_advisory_xact_lock(hashtext('temporu-appointment-mail'),hashtext(aid::text)) then return null;end if;
 if exists(select 1 from temporu_team_private.appointment_mail_outbox where appointment_id=aid and state='sending') then return null;end if;
 select * into r from temporu_team_private.appointment_mail_outbox where id=p_dispatch and state in ('pending','failed') and attempts<5 for update skip locked;
 if not found then return null;end if;
 if exists(select 1 from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed') and m.attempts<5 and (m.created_at,m.id)<(r.created_at,r.id)) then return null;end if;
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now()) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $$;
revoke all on function public.appointment_mail_claim_dispatch(uuid) from public,anon,authenticated;
grant execute on function public.appointment_mail_claim_dispatch(uuid) to service_role;

-- Preserve the original case's scope but allow its old opaque link to resolve
-- to the newer proposal for the same reservation. No client fields exposed.
create function public.absence_latest_token(p_token text) returns text
language plpgsql stable security definer set search_path='' as $$
declare original temporu_team_private.absence_offers%rowtype;current_token text;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into original from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select f.token into current_token from temporu_team_private.absence_offers f
 join temporu_team_private.absence_items i on i.id=f.item_id join public.appointments a on a.id=i.appointment_id
 where f.item_id=original.item_id and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()
 and a.status='confirmada' and (temporu_team_private.absence_snapshot(a)-'version')=f.expected
 order by f.created_at desc limit 1;
 return coalesce(current_token,p_token);
end $$;
revoke all on function public.absence_latest_token(text) from public,anon,authenticated;
grant execute on function public.absence_latest_token(text) to anon,authenticated;

create or replace function temporu_team_private.absence_request_other(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select ap.* into a from temporu_team_private.absence_items x join public.appointments ap on ap.id=x.appointment_id where x.id=o.item_id for update of ap;
 select * into o from temporu_team_private.absence_offers where id=o.id for update;
 if o.answered_at is not null and o.selected_id is null then return jsonb_build_object('status','response');end if;
 if o.withdrawn_at is not null or o.expires_at<=now() or o.answered_at is not null or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then raise exception 'Propuesta no disponible.';end if;
 update temporu_team_private.absence_offers set answered_at=now() where id=o.id;
 update temporu_team_private.absence_items set outcome='response',contact_method='online',contacted_at=now() where id=o.item_id returning * into i;
 insert into temporu_team_private.absence_history(case_id,item_id,event) values(i.case_id,i.id,'request_other');
 return jsonb_build_object('status','response');
end $$;
revoke all on function temporu_team_private.absence_request_other(text) from public,anon,authenticated;
