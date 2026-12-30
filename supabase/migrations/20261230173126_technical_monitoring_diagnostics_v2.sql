
-- QA monitoring v2: additive, no customer identifiers or raw payloads.
alter table temporu_monitor_private.monitor_incidents
 add column if not exists review_state text not null default 'pending' check(review_state in ('pending','investigating','monitoring','resolved','no_action')),
 add column if not exists review_severity text not null default 'unclassified' check(review_severity in ('critical','important','low','unclassified')),
 add column if not exists http_status integer check(http_status between 500 and 599),
 add column if not exists error_class text check(error_class in ('TypeError','ReferenceError','SyntaxError','RangeError','Error','Other')),
 add column if not exists device_os text check(device_os in ('ios','android','windows','macos','linux','other')),
 add column if not exists release_sha text check(release_sha ~ '^[0-9a-f]{40}$');
update temporu_monitor_private.monitor_incidents set review_state='resolved' where resolved_at is not null;
create table temporu_monitor_private.known_patterns(
 code text primary key, severity text not null check(severity in ('critical','important','low','unclassified')),
 diagnosis text not null check(char_length(diagnosis)<=500),
 recommendation text not null check(char_length(recommendation)<=500),
 daily_limit integer not null check(daily_limit between 1 and 1000),
 updated_at timestamptz not null default now()
);
create table temporu_monitor_private.review_history(
 id bigint generated always as identity primary key,
 incident_id uuid not null references temporu_monitor_private.monitor_incidents(id) on delete cascade,
 changed_at timestamptz not null default now(),
 old_state text not null,new_state text not null, reason text not null
);
alter table temporu_monitor_private.known_patterns enable row level security;
alter table temporu_monitor_private.review_history enable row level security;
revoke all on temporu_monitor_private.known_patterns,temporu_monitor_private.review_history from public,anon,authenticated;
create index on temporu_monitor_private.review_history(incident_id,changed_at desc);
create function temporu_monitor_private.pattern_code(p text,k text,m text,b text) returns text language sql immutable set search_path='' as $$
 select 'ERR-'||upper(p||'-'||k||'-'||m||'-'||b)
$$;
create function temporu_monitor_private.monitor_state_trigger() returns trigger language plpgsql security invoker set search_path='' as $$
declare rule temporu_monitor_private.known_patterns%rowtype;
begin
 if tg_op='INSERT' then
  select * into rule from temporu_monitor_private.known_patterns where code=temporu_monitor_private.pattern_code(new.page,new.kind,new.module,new.browser);
  if rule.severity='low' and new.occurrences<=rule.daily_limit then new.review_state='no_action';new.resolved_at=now();end if;
 elsif new.occurrences>old.occurrences then
  select * into rule from temporu_monitor_private.known_patterns where code=temporu_monitor_private.pattern_code(new.page,new.kind,new.module,new.browser);
  if old.review_state='no_action' and rule.severity='low' and new.occurrences<=rule.daily_limit then new.review_state='no_action';new.resolved_at=old.resolved_at;
  elsif old.review_state in ('resolved','no_action') then new.review_state='pending';new.resolved_at=null;
  end if;
 elsif new.resolved_at is distinct from old.resolved_at and new.review_state=old.review_state and new.resolved_at is not null then new.review_state='resolved';
 end if;
 return new;
end $$;
create trigger monitor_state_before before insert or update on temporu_monitor_private.monitor_incidents for each row execute function temporu_monitor_private.monitor_state_trigger();
create function temporu_monitor_private.monitor_history_trigger() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.review_state<>'pending' then insert into temporu_monitor_private.review_history(incident_id,old_state,new_state,reason) values(new.id,'pending',new.review_state,'known_pattern');end if;
 elsif new.review_state is distinct from old.review_state then
  insert into temporu_monitor_private.review_history(incident_id,old_state,new_state,reason) values(new.id,old.review_state,new.review_state,case when new.occurrences>old.occurrences then 'recurrence' else 'operator' end);
 end if;
 return new;
end $$;
create trigger monitor_state_after after insert or update on temporu_monitor_private.monitor_incidents for each row execute function temporu_monitor_private.monitor_history_trigger();
create function temporu_monitor_private.monitor_capture_v2(p_page text,p_kind text,p_module text,p_browser text,p_status integer,p_error_class text,p_os text,p_release text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_page is null or p_kind is null or p_module is null or p_browser is null or
 p_page not in ('agenda','booking','booking_manage','signup') or p_kind not in ('javascript','promise','asset','startup_timeout','network','server','slow_request','manual') or
 p_module not in ('bootstrap','agenda','absence','booking','auth','team','pro','api') or p_browser not in ('chromium','firefox','safari','other') then return; end if;
 perform temporu_monitor_private.monitor_capture(p_page,p_kind,p_module,p_browser);
 update temporu_monitor_private.monitor_incidents set
 http_status=case when p_status between 500 and 599 then p_status end,
 error_class=case when p_error_class in ('TypeError','ReferenceError','SyntaxError','RangeError','Error','Other') then p_error_class end,
 device_os=case when p_os in ('ios','android','windows','macos','linux','other') then p_os end,
 release_sha=case when p_release ~ '^[0-9a-f]{40}$' then p_release end
 where utc_day=timezone('UTC',now())::date and page=p_page and kind=p_kind and module=p_module and browser=p_browser;
end $$;
create function temporu_monitor_private.monitor_list_v2(p_after uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
 select i.id,i.page,i.kind,i.module,i.browser,i.occurrences,i.first_seen,i.last_seen,i.review_state,i.http_status,i.error_class,i.device_os,i.release_sha,
 temporu_monitor_private.pattern_code(i.page,i.kind,i.module,i.browser) as code,
 k.code is not null as known,case when k.severity='low' and i.occurrences>k.daily_limit then 'important' else coalesce(k.severity,i.review_severity) end as severity,
 k.daily_limit,k.diagnosis,k.recommendation,
 (select count(*) from temporu_monitor_private.manual_reports r where r.incident_id=i.id) as manual_count
 from temporu_monitor_private.monitor_incidents i left join temporu_monitor_private.known_patterns k on k.code=temporu_monitor_private.pattern_code(i.page,i.kind,i.module,i.browser)
 where i.last_seen>now()-interval '30 days' and (p_after is null or i.id>p_after) order by i.id limit 500)x),'[]'::jsonb);
end $$;
create function temporu_monitor_private.monitor_review_v2(p_id uuid,p_state text,p_severity text,p_known boolean,p_diagnosis text,p_recommendation text,p_daily_limit integer,p_seen timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare i temporu_monitor_private.monitor_incidents%rowtype; c text;
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 if p_state is null or p_state not in ('pending','investigating','monitoring','resolved','no_action') or p_severity is null or p_severity not in ('critical','important','low','unclassified') or p_known is null or p_daily_limit is null or p_daily_limit not between 1 and 1000 or char_length(coalesce(p_diagnosis,''))>500 or char_length(coalesce(p_recommendation,''))>500 then raise exception 'Datos inválidos';end if;
 select * into strict i from temporu_monitor_private.monitor_incidents where id=p_id for update;
 if i.last_seen is distinct from p_seen then raise exception 'Nueva incidencia recibida; actualiza';end if;
 c:=temporu_monitor_private.pattern_code(i.page,i.kind,i.module,i.browser);
 if p_known then
  if btrim(coalesce(p_diagnosis,''))='' then raise exception 'Indica diagnóstico';end if;
  if p_severity='low' and p_state='no_action' and i.occurrences>p_daily_limit then raise exception 'Umbral superado';end if;
  insert into temporu_monitor_private.known_patterns(code,severity,diagnosis,recommendation,daily_limit)
  values(c,p_severity,coalesce(p_diagnosis,''),coalesce(p_recommendation,''),p_daily_limit)
  on conflict(code) do update set severity=excluded.severity,diagnosis=excluded.diagnosis,recommendation=excluded.recommendation,daily_limit=excluded.daily_limit,updated_at=now();
 else
  delete from temporu_monitor_private.known_patterns where code=c;
 end if;
 update temporu_monitor_private.monitor_incidents set review_state='pending',resolved_at=null where id<>p_id and review_state='no_action' and temporu_monitor_private.pattern_code(page,kind,module,browser)=c and (not p_known or p_severity<>'low' or occurrences>p_daily_limit);
 update temporu_monitor_private.monitor_incidents set review_severity=p_severity,review_state=p_state,resolved_at=case when p_state in ('resolved','no_action') then now() else null end where id=p_id;
end $$;
create function temporu_monitor_private.monitor_detail_v2(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return jsonb_build_object('history',coalesce((select jsonb_agg(to_jsonb(h) order by h.changed_at desc) from (select changed_at,old_state,new_state,reason from temporu_monitor_private.review_history where incident_id=p_id order by changed_at desc limit 100)h),'[]'::jsonb),
 'manual',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (select id,created_at,reason,description from temporu_monitor_private.manual_reports where incident_id=p_id order by created_at desc limit 100)r),'[]'::jsonb));
end $$;
create function public.monitor_capture_v2(p_page text,p_kind text,p_module text,p_browser text,p_status integer,p_error_class text,p_os text,p_release text) returns void language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_capture_v2(p_page,p_kind,p_module,p_browser,p_status,p_error_class,p_os,p_release) $$;
create function public.monitor_list_v2(p_after uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_monitor_private.monitor_list_v2(p_after) $$;
create function public.monitor_review_v2(p_id uuid,p_state text,p_severity text,p_known boolean,p_diagnosis text,p_recommendation text,p_daily_limit integer,p_seen timestamptz) returns void language sql security invoker set search_path='' as $$ select temporu_monitor_private.monitor_review_v2(p_id,p_state,p_severity,p_known,p_diagnosis,p_recommendation,p_daily_limit,p_seen) $$;
create function public.monitor_detail_v2(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_monitor_private.monitor_detail_v2(p_id) $$;
revoke all on function public.monitor_capture_v2(text,text,text,text,integer,text,text,text),temporu_monitor_private.monitor_capture_v2(text,text,text,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.monitor_capture_v2(text,text,text,text,integer,text,text,text),temporu_monitor_private.monitor_capture_v2(text,text,text,text,integer,text,text,text) to anon,authenticated;
revoke all on function public.monitor_list_v2(uuid),temporu_monitor_private.monitor_list_v2(uuid),public.monitor_review_v2(uuid,text,text,boolean,text,text,integer,timestamptz),temporu_monitor_private.monitor_review_v2(uuid,text,text,boolean,text,text,integer,timestamptz),public.monitor_detail_v2(uuid),temporu_monitor_private.monitor_detail_v2(uuid) from public,anon,authenticated;
grant execute on function public.monitor_list_v2(uuid),temporu_monitor_private.monitor_list_v2(uuid),public.monitor_review_v2(uuid,text,text,boolean,text,text,integer,timestamptz),temporu_monitor_private.monitor_review_v2(uuid,text,text,boolean,text,text,integer,timestamptz),public.monitor_detail_v2(uuid),temporu_monitor_private.monitor_detail_v2(uuid) to authenticated;
revoke all on function temporu_monitor_private.monitor_state_trigger(),temporu_monitor_private.monitor_history_trigger(),temporu_monitor_private.pattern_code(text,text,text,text) from public,anon,authenticated;
