-- QA only. Own-business coordinates and commercial notes; no Google Places content stored except place_id.
begin;
create schema if not exists commercial_private;
revoke all on schema commercial_private from public, anon, authenticated;
grant usage on schema commercial_private to authenticated;
create table if not exists commercial_private.prospect (
  place_id text primary key check (length(place_id) between 1 and 250),
  stage text not null check (stage in ('new','contacted','interested','demo','converted','not_interested')),
  note text not null default '' check (length(note)<=1000),
  updated_at timestamptz not null default now(),
  updated_by uuid not null
);
alter table commercial_private.prospect enable row level security;
revoke all on commercial_private.prospect from public, anon, authenticated;
create or replace function commercial_private.map_data()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso denegado' using errcode='42501'; end if;
  return jsonb_build_object(
    'locations',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'address',b.address,'lat',b.lat,'lng',b.lng))
      from public.businesses b join public.installer_businesses() i on i.id=b.id),'[]'::jsonb),
    'prospects',coalesce((select jsonb_agg(jsonb_build_object('place_id',p.place_id,'stage',p.stage,'note',p.note,'updated_at',p.updated_at)) from commercial_private.prospect p),'[]'::jsonb)
  );
end; $$;
create or replace function commercial_private.save_prospect(p_place_id text,p_stage text,p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result commercial_private.prospect;
begin
  if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_place_id is null or length(p_place_id) not between 1 and 250 or p_stage is null or p_stage not in ('new','contacted','interested','demo','converted','not_interested') or length(coalesce(p_note,''))>1000 then raise exception 'Datos no válidos' using errcode='22023'; end if;
  insert into commercial_private.prospect(place_id,stage,note,updated_by)
  values(p_place_id,p_stage,coalesce(p_note,''),auth.uid())
  on conflict(place_id) do update set stage=excluded.stage,note=excluded.note,updated_by=excluded.updated_by,updated_at=pg_catalog.now()
  returning * into result;
  return jsonb_build_object('place_id',result.place_id,'stage',result.stage,'note',result.note,'updated_at',result.updated_at);
end; $$;
revoke all on function commercial_private.map_data(), commercial_private.save_prospect(text,text,text) from public, anon, authenticated;
grant execute on function commercial_private.map_data(), commercial_private.save_prospect(text,text,text) to authenticated;
create or replace function public.master_commercial_map()
returns jsonb language sql stable security invoker set search_path='' as $$ select commercial_private.map_data(); $$;
create or replace function public.master_commercial_prospect(p_place_id text,p_stage text,p_note text)
returns jsonb language sql security invoker set search_path='' as $$ select commercial_private.save_prospect(p_place_id,p_stage,p_note); $$;
revoke all on function public.master_commercial_map(), public.master_commercial_prospect(text,text,text) from public, anon, authenticated;
grant execute on function public.master_commercial_map(), public.master_commercial_prospect(text,text,text) to authenticated;
commit;
