-- PRIVATE runner only. Execute against Temporu-Test before and after frozen capture.
-- Emits metadata, object names, and integrity fingerprints; never paste output into chat/logs.
-- A matching inventory detects drift in these relations, not proof of a globally frozen system.
with tables as (
  select 'alta_clientes' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.alta_clientes t) q
  union all
  select 'appointments' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.appointments t) q
  union all
  select 'blocks' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.blocks t) q
  union all
  select 'business_members' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.business_members t) q
  union all
  select 'businesses' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.businesses t) q
  union all
  select 'clients' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.clients t) q
  union all
  select 'platform_masters' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.platform_masters t) q
  union all
  select 'services' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.services t) q
  union all
  select 'staff' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.staff t) q
  union all
  select 'pro_alert_events' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.alert_events t) q
  union all
  select 'pro_alert_preferences' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.alert_preferences t) q
  union all
  select 'pro_alerts' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.alerts t) q
  union all
  select 'pro_assignments' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.assignments t) q
  union all
  select 'pro_brands' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.brands t) q
  union all
  select 'pro_commercial_events' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.commercial_events t) q
  union all
  select 'pro_invitations' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.invitations t) q
  union all
  select 'pro_invite_delivery' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.invite_delivery t) q
  union all
  select 'pro_locations' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_pro.locations t) q
  union all
  select 'team_admin_permissions' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.admin_permissions t) q
  union all
  select 'team_audit_events' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.audit_events t) q
  union all
  select 'team_booking_aliases' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.booking_aliases t) q
  union all
  select 'team_invitations' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.invitations t) q
  union all
  select 'team_media_archive_proof' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.media_archive_proof t) q
  union all
  select 'team_media_attempts' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.media_attempts t) q
  union all
  select 'team_media_budget' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.media_budget t) q
  union all
  select 'team_media_month_budget' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.media_month_budget t) q
  union all
  select 'team_media_slots' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.media_slots t) q
  union all
  select 'team_onboarding_admin_drafts' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.onboarding_admin_drafts t) q
  union all
  select 'team_owner_professional_links' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.owner_professional_links t) q
  union all
  select 'team_permission_catalog' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from temporu_team_private.permission_catalog t) q
  union all
  select 'auth_users' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from auth.users t) q
  union all
  select 'auth_identities' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from auth.identities t) q
  union all
  select 'auth_mfa_factors' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from auth.mfa_factors t) q
  union all
  select 'storage_buckets' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from storage.buckets t) q
  union all
  select 'storage_objects' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
  from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from storage.objects t) q
  union all
  select 'migrations' as name, count(*) n, encode(sha256(convert_to(coalesce(string_agg(h,'' order by h),''),'UTF8')),'hex') fingerprint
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
  'format','temporu-qa-source-v2',
  'tables',(select jsonb_object_agg(name,jsonb_build_object('count',n,'sha256',fingerprint)) from tables),
  'media',(select coalesce(jsonb_agg(to_jsonb(media) order by version),'[]'::jsonb) from media),
  'storage',(select coalesce(jsonb_agg(to_jsonb(objects) order by file),'[]'::jsonb) from objects),
  'vault_secret_count',(select count(*) from vault.secrets)
);
