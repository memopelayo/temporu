-- QA only: first image for newly registered business; existing members use unchanged authorization.
create or replace function temporu_team_private.media_authorize_initial(p_bid uuid,p_actor uuid,p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype;
begin
 if p_actor is null or p_bid is null or p_kind not in ('logo','local') then raise exception 'media_denied' using errcode='42501'; end if;
 select * into b from public.businesses where id=p_bid for update;
 if not found then raise exception 'media_denied' using errcode='42501'; end if;
 if exists(select 1 from public.business_members where business_id=p_bid and user_id=p_actor) then
   perform temporu_team_private.media_authorize(p_bid,p_actor,true); return;
 end if;
 if b.created_by=p_actor and b.created_at>=clock_timestamp()-interval '30 minutes'
 and b.plan_status='activo' and (b.plan_expires_at is null or b.plan_expires_at>=public.city_today())
 and not exists(select 1 from temporu_team_private.media_slots where business_id=p_bid and kind=p_kind) then
   perform 1 from public.platform_masters m join auth.users u on lower(u.email)=m.email
   where u.id=p_actor and u.email_confirmed_at is not null for share of m,u;
   if found then return; end if;
 end if;
 raise exception 'media_denied' using errcode='42501';
end $$;
revoke all on function temporu_team_private.media_authorize_initial(uuid,uuid,text) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.business_media_begin(p_bid uuid, p_actor uuid, p_kind text, p_expected uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid; current_month date:=date_trunc('month',timezone('UTC',clock_timestamp()))::date;
begin
 perform temporu_team_private.media_authorize_initial(p_bid,p_actor,p_kind);
 perform temporu_team_private.media_check_revision(p_bid,p_kind,p_expected);
 insert into temporu_team_private.media_budget(business_id,day,attempts) values(p_bid,public.city_today(),1)
 on conflict(business_id) do update set day=excluded.day,attempts=case when media_budget.day=excluded.day then media_budget.attempts+1 else 1 end
 where media_budget.day<>excluded.day or media_budget.attempts<8;
 if not found then raise exception 'media_quota' using errcode='P0001'; end if;
 insert into temporu_team_private.media_month_budget(singleton,month_utc,attempts) values(true,current_month,1)
 on conflict(singleton) do update set month_utc=excluded.month_utc,attempts=case when media_month_budget.month_utc=excluded.month_utc then media_month_budget.attempts+1 else 1 end
 where media_month_budget.month_utc<excluded.month_utc or (media_month_budget.month_utc=excluded.month_utc and media_month_budget.attempts<1000);
 if not found then raise exception 'media_quota' using errcode='P0001'; end if;
 insert into temporu_team_private.media_attempts(business_id,actor,kind,expected) values(p_bid,p_actor,p_kind,p_expected) returning version into v;
 return v;
end $function$
;
CREATE OR REPLACE FUNCTION public.business_media_finish(p_bid uuid, p_actor uuid, p_kind text, p_version uuid, p_sha text, p_bytes integer, p_width integer, p_height integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a temporu_team_private.media_attempts%rowtype; max_bytes int; max_edge int;
begin
 perform temporu_team_private.media_authorize_initial(p_bid,p_actor,p_kind);
 select * into a from temporu_team_private.media_attempts where version=p_version and business_id=p_bid and actor=p_actor and kind=p_kind for update;
 if not found or a.confirmed_at is not null or a.created_at<clock_timestamp()-interval '10 minutes' then raise exception 'media_conflict' using errcode='40001'; end if;
 perform temporu_team_private.media_check_revision(p_bid,p_kind,a.expected);
 max_bytes:=case when p_kind='logo' then 128000 else 300000 end; max_edge:=case when p_kind='logo' then 384 else 1200 end;
 if p_sha is null or p_sha !~ '^[0-9a-f]{64}$' or p_bytes is null or p_bytes not between 1 and max_bytes or p_width is null or p_width not between 1 and max_edge or p_height is null or p_height not between 1 and max_edge then raise exception 'media_invalid' using errcode='22023'; end if;
 update temporu_team_private.media_attempts set confirmed_at=clock_timestamp(),sha256=p_sha,bytes=p_bytes,width=p_width,height=p_height where version=p_version;
 insert into temporu_team_private.media_slots(business_id,kind,revision,version) values(p_bid,p_kind,p_version,p_version)
 on conflict(business_id,kind) do update set revision=excluded.revision,version=excluded.version;
 insert into temporu_team_private.audit_events(business_id,actor_id,target_id,event,details) values(p_bid,p_actor,p_bid,'business.media_attached',jsonb_build_object('kind',p_kind,'version',p_version));
 return jsonb_build_object('revision',p_version,'version',p_version);
end $function$
;
