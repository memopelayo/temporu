-- Bounded, anonymous technical categories only; no user input or customer information.
create schema if not exists temporu_monitor_private;
revoke all on schema temporu_monitor_private from public,anon,authenticated;
grant usage on schema temporu_monitor_private to anon,authenticated;
create table if not exists temporu_monitor_private.retention_state (singleton boolean primary key default true check(singleton),purged_through date not null);
alter table temporu_monitor_private.retention_state enable row level security;
revoke all on temporu_monitor_private.retention_state from public,anon,authenticated;
insert into temporu_monitor_private.retention_state(purged_through) values(timezone('UTC',now())::date) on conflict(singleton) do nothing;

create table if not exists temporu_monitor_private.monitor_incidents (
  id uuid primary key default gen_random_uuid(),
  utc_day date not null default (timezone('UTC',now())::date),
  page text not null check(page in ('agenda','booking','booking_manage','signup')),
  kind text not null check(kind in ('javascript','promise','asset','startup_timeout','network','server','slow_request','manual')),
  module text not null check(module in ('bootstrap','agenda','absence','booking','auth','team','pro','api')),
  browser text not null check(browser in ('chromium','firefox','safari','other')),
  occurrences integer not null default 1 check(occurrences between 1 and 1000),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  unique(utc_day,page,kind,module,browser)
);
alter table temporu_monitor_private.monitor_incidents enable row level security;
revoke all on temporu_monitor_private.monitor_incidents from public,anon,authenticated;
create index if not exists monitor_incidents_recent on temporu_monitor_private.monitor_incidents(last_seen desc);
create or replace function temporu_monitor_private.monitor_capture(p_page text,p_kind text,p_module text,p_browser text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_page is null or p_kind is null or p_module is null or p_browser is null or
 p_page not in ('agenda','booking','booking_manage','signup') or
 p_kind not in ('javascript','promise','asset','startup_timeout','network','server','slow_request','manual') or
 p_module not in ('bootstrap','agenda','absence','booking','auth','team','pro','api') or
 p_browser not in ('chromium','firefox','safari','other') then return;end if;
 -- Perform bounded retention once on the first report of a new UTC day.
 if exists(select 1 from temporu_monitor_private.retention_state where purged_through<timezone('UTC',now())::date) then
  update temporu_monitor_private.retention_state set purged_through=timezone('UTC',now())::date where purged_through<timezone('UTC',now())::date;
  if found then delete from temporu_monitor_private.monitor_incidents where utc_day<timezone('UTC',now())::date-30;end if;
 end if;
 insert into temporu_monitor_private.monitor_incidents(page,kind,module,browser)
 values(p_page,p_kind,p_module,p_browser)
 on conflict(utc_day,page,kind,module,browser) do update
 set occurrences=temporu_monitor_private.monitor_incidents.occurrences+1,last_seen=now(),resolved_at=null
 where temporu_monitor_private.monitor_incidents.occurrences<1000;
end $$;
create or replace function temporu_monitor_private.monitor_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return (select jsonb_build_object('pending',(select count(*) from temporu_monitor_private.monitor_incidents where resolved_at is null and last_seen>now()-interval '30 days'),'items',coalesce(jsonb_agg(to_jsonb(t) order by t.last_seen desc),'[]'::jsonb)) from (select id,page,kind,module,browser,occurrences,first_seen,last_seen,resolved_at from temporu_monitor_private.monitor_incidents where last_seen>now()-interval '30 days' order by last_seen desc limit 250)t);
end $$;
create or replace function temporu_monitor_private.monitor_resolve(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 update temporu_monitor_private.monitor_incidents set resolved_at=now() where id=p_id;
end $$;
create or replace function public.monitor_capture(p_page text,p_kind text,p_module text,p_browser text)
returns void language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_capture(p_page,p_kind,p_module,p_browser) $$;
create or replace function public.monitor_summary()
returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_monitor_private.monitor_summary() $$;
create or replace function public.monitor_resolve(p_id uuid)
returns void language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_resolve(p_id) $$;
revoke all on function temporu_monitor_private.monitor_capture(text,text,text,text),public.monitor_capture(text,text,text,text) from public,anon,authenticated;
grant execute on function temporu_monitor_private.monitor_capture(text,text,text,text),public.monitor_capture(text,text,text,text) to anon,authenticated;
revoke all on function temporu_monitor_private.monitor_summary(),temporu_monitor_private.monitor_resolve(uuid),public.monitor_summary(),public.monitor_resolve(uuid) from public,anon,authenticated;
grant execute on function temporu_monitor_private.monitor_summary(),temporu_monitor_private.monitor_resolve(uuid),public.monitor_summary(),public.monitor_resolve(uuid) to authenticated;
