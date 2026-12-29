-- Manual reports: explicit opt-in text only; never attach current form values.
create table if not exists temporu_monitor_private.manual_reports(
 id uuid primary key,
 incident_id uuid not null references temporu_monitor_private.monitor_incidents(id) on delete cascade,
 utc_day date not null default timezone('UTC',now())::date,
 created_at timestamptz not null default now(),
 reason text not null check(reason in ('loading','booking','absence','notification','account','other')),
 description text check(char_length(description)<=300)
);
alter table temporu_monitor_private.manual_reports enable row level security;
revoke all on temporu_monitor_private.manual_reports from public,anon,authenticated;
create index if not exists manual_reports_day on temporu_monitor_private.manual_reports(utc_day);
create index if not exists manual_reports_incident on temporu_monitor_private.manual_reports(incident_id);
create or replace function temporu_monitor_private.monitor_submit_report(p_id uuid,p_page text,p_module text,p_browser text,p_reason text,p_description text)
returns boolean language plpgsql security definer set search_path='' as $$
declare incident uuid; detail text;
begin
 if p_id is null or p_page is null or p_module is null or p_browser is null or p_reason is null or
 p_page not in ('agenda','booking','booking_manage','signup') or p_module not in ('bootstrap','agenda','absence','booking','auth','team','pro','api') or
 p_browser not in ('chromium','firefox','safari','other') or p_reason not in ('loading','booking','absence','notification','account','other') then return false;end if;
 if char_length(coalesce(p_description,''))>300 then return false;end if;
 detail:=nullif(btrim(regexp_replace(coalesce(p_description,''),'[[:cntrl:]]',' ','g')),'');
 -- A basic privacy guard, not a guarantee of anonymization. Do not collect
 -- email addresses, links, long numbers, or obvious credentials/identifiers.
 if detail is not null and (detail ~* '(@|https?://|www\.|([0-9][ .()+-]*){7,}|[[:alnum:]_-]{24,}|(contraseña|password|token|api[ _-]?key)[[:space:]]*[:=])') then return false;end if;
 perform pg_advisory_xact_lock(742809315);
 if exists(select 1 from temporu_monitor_private.manual_reports where id=p_id) then return true;end if;
 if (select count(*) from temporu_monitor_private.manual_reports where utc_day=timezone('UTC',now())::date)>=100 then return false;end if;
 perform temporu_monitor_private.monitor_capture(p_page,'manual',p_module,p_browser);
 select id into incident from temporu_monitor_private.monitor_incidents where utc_day=timezone('UTC',now())::date and page=p_page and kind='manual' and module=p_module and browser=p_browser;
 if incident is null then return false;end if;
 insert into temporu_monitor_private.manual_reports(id,incident_id,reason,description) values(p_id,incident,p_reason,detail);
 return true;
end $$;
create or replace function temporu_monitor_private.monitor_manual_reports()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from
   (select r.id,r.incident_id,r.reason,r.description,r.created_at,i.page,i.module,i.browser,i.resolved_at
    from temporu_monitor_private.manual_reports r join temporu_monitor_private.monitor_incidents i on i.id=r.incident_id
    where r.created_at>now()-interval '30 days' order by r.created_at desc limit 100)x),'[]'::jsonb);
end $$;
create or replace function public.monitor_submit_report(p_id uuid,p_page text,p_module text,p_browser text,p_reason text,p_description text)
returns boolean language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_submit_report(p_id,p_page,p_module,p_browser,p_reason,p_description) $$;
create or replace function public.monitor_manual_reports()
returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_monitor_private.monitor_manual_reports() $$;
revoke all on function public.monitor_submit_report(uuid,text,text,text,text,text),temporu_monitor_private.monitor_submit_report(uuid,text,text,text,text,text),public.monitor_manual_reports(),temporu_monitor_private.monitor_manual_reports() from public,anon,authenticated;
grant execute on function public.monitor_submit_report(uuid,text,text,text,text,text),temporu_monitor_private.monitor_submit_report(uuid,text,text,text,text,text) to anon,authenticated;
grant execute on function public.monitor_manual_reports(),temporu_monitor_private.monitor_manual_reports() to authenticated;
