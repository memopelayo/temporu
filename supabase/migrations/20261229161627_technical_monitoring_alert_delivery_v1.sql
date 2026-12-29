-- Delivery ledger for the technical digest only, independent of appointment mail.
create table if not exists temporu_monitor_private.alert_delivery (
 id uuid primary key default gen_random_uuid(),
 claimed_at timestamptz not null default now(),
 state text not null default 'claimed' check(state in ('claimed','sent','failed','unknown'))
);
alter table temporu_monitor_private.alert_delivery enable row level security;
revoke all on temporu_monitor_private.alert_delivery from public,anon,authenticated;
grant usage on schema temporu_monitor_private to service_role;
create or replace function temporu_monitor_private.monitor_alert_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous timestamptz; n integer; events bigint; recipient text; delivery uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(742809314);
 delete from temporu_monitor_private.alert_delivery where claimed_at<now()-interval '30 days';
 if exists(select 1 from temporu_monitor_private.alert_delivery where claimed_at>now()-interval '1 hour')
 or (select count(*) from temporu_monitor_private.alert_delivery where claimed_at>now()-interval '24 hours')>=4 then return null;end if;
 select coalesce(max(claimed_at),now()-interval '24 hours') into previous from temporu_monitor_private.alert_delivery where state in ('claimed','sent','unknown');
 select count(*)::integer,coalesce(sum(occurrences),0) into n,events from temporu_monitor_private.monitor_incidents
 where resolved_at is null and last_seen>greatest(previous,now()-interval '24 hours')
 and (kind in ('startup_timeout','manual') or (kind in ('server','javascript','asset') and occurrences>=2));
 if n=0 then return null;end if;
 select case when count(*)=1 then min(u.email) else null end into recipient
 from public.platform_masters m join auth.users u on lower(u.email)=m.email where u.email_confirmed_at is not null;
 if recipient is null then return null;end if;
 insert into temporu_monitor_private.alert_delivery default values returning id into delivery;
 return jsonb_build_object('id',delivery,'recipient',recipient,'groups',n,'events',events);
end $$;
create or replace function temporu_monitor_private.monitor_alert_finish(p_id uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state is null or p_state not in ('sent','failed','unknown') then return;end if;
 update temporu_monitor_private.alert_delivery set state=p_state where id=p_id and state='claimed';
end $$;
create or replace function public.monitor_alert_claim()
returns jsonb language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_alert_claim() $$;
create or replace function public.monitor_alert_finish(p_id uuid,p_state text)
returns void language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_alert_finish(p_id,p_state) $$;
revoke all on function public.monitor_alert_claim(),public.monitor_alert_finish(uuid,text),temporu_monitor_private.monitor_alert_claim(),temporu_monitor_private.monitor_alert_finish(uuid,text) from public,anon,authenticated;
grant execute on function public.monitor_alert_claim(),public.monitor_alert_finish(uuid,text),temporu_monitor_private.monitor_alert_claim(),temporu_monitor_private.monitor_alert_finish(uuid,text) to service_role;
