create schema if not exists temporu_account_private;
revoke all on schema temporu_account_private from public, anon, authenticated;
grant usage on schema temporu_account_private to authenticated;
create or replace function temporu_account_private.account_security_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); sid text := auth.jwt()->>'session_id'; result jsonb;
begin
  if uid is null or sid is null or not exists(select 1 from auth.sessions s where s.user_id=uid and s.id::text=sid and (s.not_after is null or s.not_after>now())) then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(to_jsonb(x) order by x.this_session desc,x.last_seen desc) from (
      select s.id::text=sid as this_session, s.created_at, coalesce(s.refreshed_at at time zone 'UTC',s.updated_at,s.created_at) as last_seen,
      case when coalesce(s.user_agent,'') ~* 'android' then 'Android' when coalesce(s.user_agent,'') ~* 'iphone|ipad' then 'iPhone / iPad' when coalesce(s.user_agent,'') ~* 'windows' then 'Windows' when coalesce(s.user_agent,'') ~* 'macintosh|mac os' then 'Mac' when coalesce(s.user_agent,'') ~* 'linux' then 'Linux' else 'Navegador o dispositivo' end as device
      from auth.sessions s where s.user_id=uid and (s.not_after is null or s.not_after>now()) and (s.id::text=sid or exists(select 1 from auth.refresh_tokens t where t.session_id=s.id and t.revoked=false))
      order by (s.id::text=sid) desc,coalesce(s.refreshed_at at time zone 'UTC',s.updated_at,s.created_at) desc limit 20
    ) x),'[]'::jsonb),
    'activity', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (
      select l.created_at, l.payload->>'action' as action from auth.audit_log_entries l
      where l.payload->>'actor_id'=uid::text and l.created_at>=now()-interval '30 days'
      and l.payload->>'action' in ('login','logout','user_updated_password','user_recovery_requested','user_reauthenticate_requested','passkey_created','passkey_updated','passkey_deleted','factor_unenrolled','factor_updated','identity_linked','identity_unlinked')
      order by l.created_at desc limit 20
    ) a),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function temporu_account_private.account_security_overview() from public,anon,authenticated;
grant execute on function temporu_account_private.account_security_overview() to authenticated;
create or replace function public.account_security_overview()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select temporu_account_private.account_security_overview()
$$;
revoke all on function public.account_security_overview() from public,anon,authenticated;
grant execute on function public.account_security_overview() to authenticated;

