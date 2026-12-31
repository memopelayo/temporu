-- Solo/Team preparatory schema. No timetable can be enabled until the coordinated release.
-- Null inherits the branch timetable; non-null is the complete recurring week.
alter table public.staff add column if not exists weekly_hours jsonb;
create or replace function temporu_team_private.weekly_hours_valid(p_hours jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare h jsonb; seen integer[]:=array[]::integer[]; d integer;
begin
 if p_hours is null then return true; end if;
 if jsonb_typeof(p_hours) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_hours)<>7 then return false; end if;
 for h in select value from jsonb_array_elements(p_hours) loop
  if jsonb_typeof(h) is distinct from 'object' or coalesce(h->>'dow','')!~'^[0-6]$' or jsonb_typeof(h->'closed') is distinct from 'boolean' then return false; end if;
  d:=(h->>'dow')::integer;
  if d=any(seen) then return false; end if; seen:=array_append(seen,d);
  if not (h->>'closed')::boolean and (coalesce(h->>'open','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(h->>'close','')!~'^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' or h->>'open'>=h->>'close') then return false; end if;
 end loop;
 return true;
end $$;
alter table public.staff add constraint staff_weekly_hours_valid check (temporu_team_private.weekly_hours_valid(weekly_hours));
create or replace function temporu_team_private.weekly_hours_allow(p_hours jsonb,p_day date,p_start integer,p_end integer)
returns boolean language sql immutable set search_path='' as $$
 select p_hours is null or exists(select 1 from jsonb_array_elements(p_hours) h
 where (h->>'dow')::integer=extract(dow from p_day)::integer and not coalesce((h->>'closed')::boolean,false)
 and public.hhmm_min(h->>'open')<=p_start and p_end<=public.hhmm_min(h->>'close'))
$$;
alter table public.staff add constraint staff_weekly_hours_release_pending check (weekly_hours is null);
