begin;
create table if not exists commercial_private.market_analysis_usage(day date primary key, requests integer not null check(requests between 0 and 10));
alter table commercial_private.market_analysis_usage enable row level security;
revoke all on commercial_private.market_analysis_usage from public, anon, authenticated;
create or replace function commercial_private.reserve_market_analysis() returns boolean
language plpgsql security definer set search_path='' as $$
declare used integer;
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso denegado' using errcode='42501'; end if;
 insert into commercial_private.market_analysis_usage(day,requests) values ((pg_catalog.now() at time zone 'America/Mexico_City')::date,1)
 on conflict(day) do update set requests=commercial_private.market_analysis_usage.requests+1
 where commercial_private.market_analysis_usage.requests<10 returning requests into used;
 return used is not null;
end; $$;
revoke all on function commercial_private.reserve_market_analysis() from public, anon, authenticated;
grant execute on function commercial_private.reserve_market_analysis() to authenticated;
create or replace function public.master_market_analysis_reserve() returns boolean
language sql security invoker set search_path='' as $$ select commercial_private.reserve_market_analysis(); $$;
revoke all on function public.master_market_analysis_reserve() from public, anon, authenticated;
grant execute on function public.master_market_analysis_reserve() to authenticated;
commit;
