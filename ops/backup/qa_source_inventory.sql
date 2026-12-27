-- PRIVATE runner only. Execute against Temporu-Test before and after frozen capture.
-- Emits metadata, object names, and integrity fingerprints; never paste output into chat/logs.
-- A matching inventory detects drift in these relations, not proof of a globally frozen system.
with tables as (
  select 'businesses' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.businesses t) q
  union all
  select 'appointments', count(*), encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex')
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.appointments t) q
  union all
  select 'auth_users', count(*), encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex')
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from auth.users t) q
  union all
  select 'auth_identities', count(*), encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex')
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from auth.identities t) q
  union all
  select 'migrations', count(*), encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex')
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from supabase_migrations.schema_migrations t) q
), media as (
  select s.version, s.business_id, s.kind as media_kind, a.sha256, a.bytes,
         (a.confirmed_at is not null and a.gc_done_at is null and a.business_id=s.business_id and a.kind=s.kind) as confirmed
  from temporu_team_private.media_slots s left join temporu_team_private.media_attempts a on a.version=s.version
  where s.version is not null
), objects as (
  select 'storage/'||bucket_id||'/'||name as file from storage.objects
)
select jsonb_build_object(
  'format','temporu-qa-source-v1',
  'tables',(select jsonb_object_agg(name,jsonb_build_object('count',n,'sha256',fingerprint)) from tables),
  'media',(select coalesce(jsonb_agg(to_jsonb(media) order by version),'[]'::jsonb) from media),
  'storage',(select coalesce(jsonb_agg(to_jsonb(objects) order by file),'[]'::jsonb) from objects),
  'vault_secret_count',(select count(*) from vault.secrets)
);
