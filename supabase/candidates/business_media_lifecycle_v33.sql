-- QA candidate: no external delete or schedule is enabled by this migration.
-- Retain the ledger if a business is deleted. Only trusted begin inserts new attempts.
alter table temporu_team_private.media_attempts
 drop constraint media_attempts_business_id_fkey,
 add column retired_at timestamptz,
 add column gc_token uuid,
 add column gc_lease_until timestamptz,
 add column gc_done_at timestamptz;
create index media_attempts_gc on temporu_team_private.media_attempts(created_at) where gc_done_at is null;
create table temporu_team_private.media_month_budget(
 singleton boolean primary key default true check(singleton),
 month_utc date not null, attempts int not null check(attempts between 1 and 1000)
);
create table temporu_team_private.media_archive_proof(
 version uuid primary key references temporu_team_private.media_attempts(version),
 manifest_id text not null check(length(manifest_id) between 1 and 300),
 r2_ref text not null check(length(r2_ref) between 1 and 512),
 drive_ref text not null check(length(drive_ref) between 1 and 512),
 plain_sha text not null check(plain_sha ~ '^[0-9a-f]{64}$'),
 cipher_sha text not null check(cipher_sha ~ '^[0-9a-f]{64}$'),
 verified_at timestamptz not null default clock_timestamp()
);
alter table temporu_team_private.media_month_budget enable row level security;
alter table temporu_team_private.media_archive_proof enable row level security;
revoke all on temporu_team_private.media_month_budget,temporu_team_private.media_archive_proof from public,anon,authenticated,service_role;

-- Old active refs have a grace interval measured from actual replacement/removal.
create function temporu_team_private.media_mark_retired() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.version is not null and (tg_op='DELETE' or old.version is distinct from new.version) then
  update temporu_team_private.media_attempts set retired_at=coalesce(retired_at,clock_timestamp()) where version=old.version;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function temporu_team_private.media_mark_retired() from public,anon,authenticated,service_role;
create trigger media_mark_retired after update of version or delete on temporu_team_private.media_slots
 for each row execute function temporu_team_private.media_mark_retired();
update temporu_team_private.media_attempts a set retired_at=clock_timestamp()
 where a.confirmed_at is not null and not exists(select 1 from temporu_team_private.media_slots s where s.version=a.version);

-- Global project budget in addition to the existing 8 attempts/business/day.
-- At most 3 transforms per attempt: 1000 attempts per UTC month is a provisional cap.
create or replace function public.business_media_begin(p_bid uuid,p_actor uuid,p_kind text,p_expected uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $$
declare v uuid; current_month date:=date_trunc('month',timezone('UTC',clock_timestamp()))::date;
begin
 perform temporu_team_private.media_authorize(p_bid,p_actor,true);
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
end $$;
revoke all on function public.business_media_begin(uuid,uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.business_media_begin(uuid,uuid,text,uuid) to service_role;

-- Proof API is for a future trusted backup runner, not clients. Both independently
-- verified encrypted copies must share the exact ciphertext digest. The manifest
-- must be restorable and pin both copies for every dependent retained DB snapshot.
create function public.business_media_record_archive(p_version uuid,p_manifest text,p_r2 text,p_drive text,p_plain_sha text,p_cipher_sha text)
returns void language plpgsql volatile security definer set search_path='' as $$
declare a temporu_team_private.media_attempts%rowtype;
begin
 select * into a from temporu_team_private.media_attempts where version=p_version for update;
 if not found or a.confirmed_at is null or a.sha256 is distinct from p_plain_sha or a.gc_done_at is not null then raise exception 'media_invalid' using errcode='22023';end if;
 insert into temporu_team_private.media_archive_proof(version,manifest_id,r2_ref,drive_ref,plain_sha,cipher_sha)
 values(p_version,p_manifest,p_r2,p_drive,p_plain_sha,p_cipher_sha)
 on conflict(version) do nothing;
 -- Do not allow rewriting evidence for an existing immutable version.
 if not exists(select 1 from temporu_team_private.media_archive_proof where version=p_version and manifest_id=p_manifest and r2_ref=p_r2 and drive_ref=p_drive and plain_sha=p_plain_sha and cipher_sha=p_cipher_sha) then raise exception 'media_conflict' using errcode='40001';end if;
end $$;

-- No object that can still become active (finish window 10 min), active ref,
-- previous/current history or unverified archive is eligible.
create function public.business_media_gc_claim(p_limit int,p_allow_archived boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if p_limit is null or p_limit not between 1 and 20 or p_allow_archived is null then raise exception 'media_invalid' using errcode='22023';end if;
 with candidates as (
  select a.version from temporu_team_private.media_attempts a
  where a.gc_done_at is null and (a.gc_lease_until is null or a.gc_lease_until<clock_timestamp())
   and not exists(select 1 from temporu_team_private.media_slots s where s.version=a.version)
   and (
    (a.confirmed_at is null and a.created_at<clock_timestamp()-interval '48 hours')
    or (p_allow_archived and a.confirmed_at is not null and a.retired_at<clock_timestamp()-interval '7 days'
     and exists(select 1 from temporu_team_private.media_archive_proof p where p.version=a.version and p.plain_sha=a.sha256)
     and (select count(*) from temporu_team_private.media_attempts newer where newer.business_id=a.business_id and newer.kind=a.kind and newer.confirmed_at is not null and (newer.confirmed_at,newer.version)>(a.confirmed_at,a.version))>=2)
   )
   order by a.created_at,a.version limit p_limit for update of a skip locked
 ), claimed as (
  update temporu_team_private.media_attempts a set gc_token=gen_random_uuid(),gc_lease_until=clock_timestamp()+interval '10 minutes'
  from candidates c where a.version=c.version
  returning a.business_id,a.kind,a.version,a.gc_token
 )
 select coalesce(jsonb_agg(to_jsonb(claimed)),'[]'::jsonb) into result from claimed;
 return result;
end $$;

create function public.business_media_gc_done(p_version uuid,p_token uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $$
begin
 update temporu_team_private.media_attempts a set gc_done_at=clock_timestamp(),gc_lease_until=null
 where a.version=p_version and a.gc_token=p_token and a.gc_done_at is null and a.gc_lease_until>=clock_timestamp()
  and not exists(select 1 from temporu_team_private.media_slots s where s.version=a.version);
 return found;
end $$;
revoke all on function public.business_media_record_archive(uuid,text,text,text,text,text), public.business_media_gc_claim(int,boolean), public.business_media_gc_done(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.business_media_record_archive(uuid,text,text,text,text,text), public.business_media_gc_claim(int,boolean), public.business_media_gc_done(uuid,uuid) to service_role;
