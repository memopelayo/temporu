-- QA candidate. Only the trusted, authenticated Edge gateway may call these RPCs.
create table temporu_team_private.media_attempts (
 version uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 actor uuid not null, kind text not null check(kind in ('logo','local')),
 expected uuid, created_at timestamptz not null default clock_timestamp(),
 confirmed_at timestamptz, sha256 text, bytes int, width int, height int
);
create index media_attempts_business_created on temporu_team_private.media_attempts(business_id,created_at);
create table temporu_team_private.media_slots (
 business_id uuid not null references public.businesses(id) on delete cascade,
 kind text not null check(kind in ('logo','local')),
 revision uuid not null, version uuid references temporu_team_private.media_attempts(version),
 primary key(business_id,kind)
);
create table temporu_team_private.media_budget (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 day date not null, attempts int not null check(attempts between 1 and 8)
);
alter table temporu_team_private.media_attempts enable row level security;
alter table temporu_team_private.media_slots enable row level security;
alter table temporu_team_private.media_budget enable row level security;
revoke all on temporu_team_private.media_attempts,temporu_team_private.media_slots,temporu_team_private.media_budget from public,anon,authenticated,service_role;

-- Lock business then membership; revocation/suspension locks the same membership row.
-- Explicit actor is accepted ONLY from the service-role gateway after getUser().
create function temporu_team_private.media_authorize(p_bid uuid,p_actor uuid,p_write boolean)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare b public.businesses%rowtype; m public.business_members%rowtype; allowed boolean;
begin
 if p_bid is null or p_actor is null then raise exception 'media_denied' using errcode='42501'; end if;
 select * into b from public.businesses where id=p_bid for update;
 if not found then raise exception 'media_denied' using errcode='42501'; end if;
 select * into m from public.business_members where business_id=p_bid and user_id=p_actor for update;
 if not found or m.suspended_at is not null or (m.role<>'owner' and (m.role<>'admin' or b.plan not in ('barberia','pro') or not exists(
  select 1 from temporu_team_private.admin_permissions where business_id=p_bid and user_id=p_actor and permission='business.brand' and (expires_at is null or expires_at>clock_timestamp())
  ))) then raise exception 'media_denied' using errcode='42501'; end if;
 allowed:=b.plan_status='activo' and (b.plan_expires_at is null or b.plan_expires_at>=public.city_today());
 if p_write and not allowed then raise exception 'media_denied' using errcode='42501'; end if;
 return allowed;
end $$;
revoke all on function temporu_team_private.media_authorize(uuid,uuid,boolean) from public,anon,authenticated,service_role;

create function temporu_team_private.media_check_revision(p_bid uuid,p_kind text,p_expected uuid)
returns void language plpgsql set search_path='' as $$
declare current_revision uuid;
begin
 if p_kind is null or p_kind not in ('logo','local') then raise exception 'media_invalid' using errcode='22023'; end if;
 select revision into current_revision from temporu_team_private.media_slots where business_id=p_bid and kind=p_kind;
 if current_revision is distinct from p_expected then raise exception 'media_conflict' using errcode='40001'; end if;
end $$;
revoke all on function temporu_team_private.media_check_revision(uuid,text,uuid) from public,anon,authenticated,service_role;

create function public.business_media_state(p_bid uuid,p_actor uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare allowed boolean;
begin
 allowed:=temporu_team_private.media_authorize(p_bid,p_actor,false);
 return jsonb_build_object('writable',allowed,'slots',coalesce((select jsonb_object_agg(kind,jsonb_build_object('revision',revision,'version',version)) from temporu_team_private.media_slots where business_id=p_bid),'{}'::jsonb));
end $$;

create function public.business_media_begin(p_bid uuid,p_actor uuid,p_kind text,p_expected uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $$
declare v uuid;
begin
 perform temporu_team_private.media_authorize(p_bid,p_actor,true);
 perform temporu_team_private.media_check_revision(p_bid,p_kind,p_expected);
 insert into temporu_team_private.media_budget(business_id,day,attempts) values(p_bid,public.city_today(),1)
 on conflict(business_id) do update set day=excluded.day,attempts=case when media_budget.day=excluded.day then media_budget.attempts+1 else 1 end
 where media_budget.day<>excluded.day or media_budget.attempts<8;
 if not found then raise exception 'media_quota' using errcode='P0001'; end if;
 insert into temporu_team_private.media_attempts(business_id,actor,kind,expected) values(p_bid,p_actor,p_kind,p_expected) returning version into v;
 return v;
end $$;

create function public.business_media_finish(p_bid uuid,p_actor uuid,p_kind text,p_version uuid,p_sha text,p_bytes int,p_width int,p_height int)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare a temporu_team_private.media_attempts%rowtype; max_bytes int; max_edge int;
begin
 perform temporu_team_private.media_authorize(p_bid,p_actor,true);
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
end $$;

create function public.business_media_remove(p_bid uuid,p_actor uuid,p_kind text,p_expected uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare v uuid:=gen_random_uuid();
begin
 perform temporu_team_private.media_authorize(p_bid,p_actor,true);
 perform temporu_team_private.media_check_revision(p_bid,p_kind,p_expected);
 insert into temporu_team_private.media_slots(business_id,kind,revision,version) values(p_bid,p_kind,v,null)
 on conflict(business_id,kind) do update set revision=excluded.revision,version=null;
 insert into temporu_team_private.audit_events(business_id,actor_id,target_id,event,details) values(p_bid,p_actor,p_bid,'business.media_removed',jsonb_build_object('kind',p_kind));
 return jsonb_build_object('revision',v,'version',null);
end $$;

-- Existing public_business publishes every configured business slug, including read-only agendas.
-- Only the current active slot is returned; no list of objects/attempts, no user metadata.
create function public.business_media_public(p_bid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_object_agg(kind,jsonb_build_object('version',version)) from temporu_team_private.media_slots where business_id=p_bid),'{}'::jsonb)
 where exists(select 1 from public.businesses where id=p_bid);
$$;

revoke all on function public.business_media_state(uuid,uuid), public.business_media_begin(uuid,uuid,text,uuid), public.business_media_finish(uuid,uuid,text,uuid,text,int,int,int), public.business_media_remove(uuid,uuid,text,uuid), public.business_media_public(uuid) from public,anon,authenticated,service_role;
grant execute on function public.business_media_state(uuid,uuid), public.business_media_begin(uuid,uuid,text,uuid), public.business_media_finish(uuid,uuid,text,uuid,text,int,int,int), public.business_media_remove(uuid,uuid,text,uuid), public.business_media_public(uuid) to service_role;
