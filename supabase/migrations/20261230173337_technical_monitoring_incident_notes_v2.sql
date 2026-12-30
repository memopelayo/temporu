alter table temporu_monitor_private.monitor_incidents add column diagnosis text check(char_length(diagnosis)<=500),add column recommendation text check(char_length(recommendation)<=500);
create or replace function temporu_monitor_private.monitor_list_v2(p_after uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_platform_master(),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
 select i.id,i.page,i.kind,i.module,i.browser,i.occurrences,i.first_seen,i.last_seen,i.review_state,i.http_status,i.error_class,i.device_os,i.release_sha,
 temporu_monitor_private.pattern_code(i.page,i.kind,i.module,i.browser) as code,
 k.code is not null as known,case when k.severity='low' and i.occurrences>k.daily_limit then 'important' else coalesce(k.severity,i.review_severity) end as severity,
 k.daily_limit,coalesce(k.diagnosis,i.diagnosis) as diagnosis,coalesce(k.recommendation,i.recommendation) as recommendation,
 (select count(*) from temporu_monitor_private.manual_reports r where r.incident_id=i.id) as manual_count
 from temporu_monitor_private.monitor_incidents i left join temporu_monitor_private.known_patterns k on k.code=temporu_monitor_private.pattern_code(i.page,i.kind,i.module,i.browser)
 where i.last_seen>now()-interval '30 days' and (p_after is null or i.id>p_after) order by i.id limit 500)x),'[]'::jsonb);
end $$;
create or replace function temporu_monitor_private.monitor_review_v2(p_id uuid,p_state text,p_severity text,p_known boolean,p_diagnosis text,p_recommendation text,p_daily_limit integer,p_seen timestamptz)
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
 update temporu_monitor_private.monitor_incidents set diagnosis=nullif(btrim(coalesce(p_diagnosis,'')),''),recommendation=nullif(btrim(coalesce(p_recommendation,'')),''),review_severity=p_severity,review_state=p_state,resolved_at=case when p_state in ('resolved','no_action') then now() else null end where id=p_id;
end $$;
