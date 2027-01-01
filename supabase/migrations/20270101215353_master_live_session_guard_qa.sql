create or replace function temporu_account_private.valid_master_session()
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from public.platform_masters m
   join auth.users u on lower(u.email)=m.email
   join auth.sessions s on s.user_id=u.id
   where u.id=auth.uid() and u.email_confirmed_at is not null
     and s.id=case when (auth.jwt()->>'session_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then (auth.jwt()->>'session_id')::uuid else null end
     and (s.not_after is null or s.not_after>now())
     and exists(select 1 from auth.refresh_tokens t where t.session_id=s.id and t.revoked=false)
 );
$$;
revoke all on function temporu_account_private.valid_master_session() from public,anon,authenticated;
grant execute on function temporu_account_private.valid_master_session() to authenticated;
create or replace function public.is_platform_master()
returns boolean language sql stable security invoker set search_path='' as $$
 select temporu_account_private.valid_master_session()
$$;
revoke all on function public.is_platform_master() from public,anon,authenticated;
grant execute on function public.is_platform_master() to authenticated;
