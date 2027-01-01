-- Cosmetic identity recognition only. This token is NOT authentication or authorization.
create schema if not exists temporu_private;
revoke all on schema temporu_private from public, anon, authenticated;
create table if not exists temporu_private.master_login_devices (
  token_hash bytea primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table temporu_private.master_login_devices enable row level security;
revoke all on temporu_private.master_login_devices from public, anon, authenticated;
create index if not exists master_login_devices_user_idx on temporu_private.master_login_devices(user_id);

create or replace function public.temporary_master_appearance_issue(p_previous text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
  v_user uuid := auth.uid();
begin
  if v_user is null or not public.is_platform_master() then
    raise exception 'Not authorized' using errcode='42501';
  end if;
  delete from temporu_private.master_login_devices where expires_at <= now();
  if p_previous ~ '^[0-9a-f]{64}$' then
    delete from temporu_private.master_login_devices where user_id=v_user
      and token_hash=extensions.digest(p_previous,'sha256');
  end if;
  v_token := encode(extensions.gen_random_bytes(32),'hex');
  insert into temporu_private.master_login_devices(token_hash,user_id,expires_at)
    values(extensions.digest(v_token,'sha256'),v_user,now()+ interval '30 days');
  return v_token;
end; $$;

create or replace function public.temporary_master_appearance_check(p_token text,p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_token ~ '^[0-9a-f]{64}$' and length(p_email) between 3 and 320 then
    exists (
      select 1 from temporu_private.master_login_devices d
      join auth.users u on u.id=d.user_id
      join public.platform_masters m on m.email=lower(u.email)
      where d.token_hash=extensions.digest(p_token,'sha256')
        and d.expires_at>now() and u.email_confirmed_at is not null
        and lower(u.email)=lower(btrim(p_email))
    )
  else false end;
$$;

create or replace function public.temporary_master_appearance_forget(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_token ~ '^[0-9a-f]{64}$' then
    delete from temporu_private.master_login_devices where token_hash=extensions.digest(p_token,'sha256');
  end if;
end; $$;

revoke all on function public.temporary_master_appearance_issue(text) from public, anon, authenticated;
grant execute on function public.temporary_master_appearance_issue(text) to authenticated;
revoke all on function public.temporary_master_appearance_check(text,text) from public, anon, authenticated;
grant execute on function public.temporary_master_appearance_check(text,text) to anon, authenticated;
revoke all on function public.temporary_master_appearance_forget(text) from public, anon, authenticated;
grant execute on function public.temporary_master_appearance_forget(text) to anon, authenticated;
