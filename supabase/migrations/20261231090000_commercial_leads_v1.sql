-- Additive CRM, isolated from tenant/client/patient records.
create table public.commercial_lead_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  division text not null check (division in ('negocios','salud')),
  primary key(user_id,division)
);
create table public.commercial_leads (
  id uuid primary key default gen_random_uuid(),
  division text not null check (division in ('negocios','salud')),
  name text not null default '' check (char_length(name)<=160),
  email text not null check (char_length(email)<=254 and email=lower(trim(email)) and email ~ '^[^ @]+@[^ @]+\.[^ @]+$'),
  phone text not null default '' check(char_length(phone)<=40),
  profession text not null default '' check(char_length(profession)<=120),
  source text not null check(source in ('herramientas','manual','referido','importacion','mapa')),
  tool text not null default '' check(char_length(tool)<=80),
  stage text not null default 'nuevo' check(stage in ('nuevo','contactado','interesado','demo','convertido','no_interesado','futuro')),
  next_contact date,
  contact_opt_in boolean not null default false,
  consent_at timestamptz,
  consent_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique(division,email),
  check(not contact_opt_in or (consent_at is not null and consent_version is not null))
);
create index commercial_leads_followup_idx on public.commercial_leads(division,next_contact,stage);
create table public.commercial_lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.commercial_leads(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  note text not null check(char_length(note) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index commercial_lead_notes_lead_idx on public.commercial_lead_notes(lead_id,created_at desc);
-- Rate bucket contains only a short-lived keyed hash, never the IP itself.
create table public.commercial_lead_rate (
  bucket text not null, slot timestamptz not null, hits integer not null default 1,
  primary key(bucket,slot)
);
alter table public.commercial_lead_access enable row level security;
alter table public.commercial_leads enable row level security;
alter table public.commercial_lead_notes enable row level security;
alter table public.commercial_lead_rate enable row level security;
revoke all on public.commercial_lead_access,public.commercial_leads,public.commercial_lead_notes,public.commercial_lead_rate from anon,authenticated,public;

create function public.commercial_lead_scopes() returns text[]
language sql stable security definer set search_path='' as $$
 select case when auth.uid() is null then array[]::text[]
 when public.is_platform_master() then array['negocios','salud']::text[]
 else coalesce((select array_agg(a.division order by a.division) from public.commercial_lead_access a where a.user_id=auth.uid()),array[]::text[]) end;
$$;
revoke all on function public.commercial_lead_scopes() from public,anon;
grant execute on function public.commercial_lead_scopes() to authenticated;

create function public.commercial_leads_list(p_division text,p_limit int default 100,p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(p_division=any(public.commercial_lead_scopes()),false) then raise exception 'Sin acceso' using errcode='42501'; end if;
 return jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(l) order by l.updated_at desc,l.id)
 from (select * from public.commercial_leads where division=p_division order by updated_at desc,id limit least(greatest(coalesce(p_limit,100),1),200) offset greatest(coalesce(p_offset,0),0)) l),'[]'::jsonb),
 'total',(select count(*) from public.commercial_leads where division=p_division),
 'counts',(select coalesce(jsonb_object_agg(stage,n),'{}'::jsonb) from (select stage,count(*) n from public.commercial_leads where division=p_division group by stage) s),
 'due',(select count(*) from public.commercial_leads where division=p_division and next_contact<=current_date and stage not in ('convertido','no_interesado')));
end $$;
create function public.commercial_lead_save(p_division text,p_payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_email text:=lower(trim(coalesce(p_payload->>'email','')));
begin
 if not coalesce(p_division=any(public.commercial_lead_scopes()),false) then raise exception 'Sin acceso' using errcode='42501'; end if;
 if p_payload->>'id' is null then
   insert into public.commercial_leads(division,name,email,phone,profession,source)
   values(p_division,trim(coalesce(p_payload->>'name','')),v_email,trim(coalesce(p_payload->>'phone','')),trim(coalesce(p_payload->>'profession','')),
   case when p_payload->>'source' in ('manual','referido','importacion','mapa') then p_payload->>'source' else 'manual' end)
   on conflict(division,email) do nothing returning id into v_id;
   if v_id is null then raise exception 'Ya existe un lead con ese correo en esta división.'; end if;
 else
   update public.commercial_leads set stage=coalesce(p_payload->>'stage',stage),next_contact=case when p_payload?'next_contact' then nullif(p_payload->>'next_contact','')::date else next_contact end,updated_at=now()
   where id=(p_payload->>'id')::uuid and division=p_division returning id into v_id;
   if v_id is null then raise exception 'Lead no disponible' using errcode='42501'; end if;
 end if;
 if length(trim(coalesce(p_payload->>'note','')))>0 then
   insert into public.commercial_lead_notes(lead_id,actor_id,note) values(v_id,auth.uid(),trim(p_payload->>'note'));
 end if;
 return v_id;
end $$;
create function public.commercial_lead_notes_list(p_division text,p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(p_division=any(public.commercial_lead_scopes()),false) or not exists(select 1 from public.commercial_leads where id=p_id and division=p_division) then raise exception 'Sin acceso' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select id,note,created_at from public.commercial_lead_notes where lead_id=p_id order by created_at desc limit 100) n),'[]'::jsonb);
end $$;
-- Remove/revoke on request: intentionally requires a scoped operator.
create function public.commercial_lead_delete(p_division text,p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(p_division=any(public.commercial_lead_scopes()),false) then raise exception 'Sin acceso' using errcode='42501'; end if;
 delete from public.commercial_leads where id=p_id and division=p_division;
 return found;
end $$;
revoke all on function public.commercial_leads_list(text,int,int),public.commercial_lead_save(text,jsonb),public.commercial_lead_notes_list(text,uuid),public.commercial_lead_delete(text,uuid) from public,anon;
grant execute on function public.commercial_leads_list(text,int,int),public.commercial_lead_save(text,jsonb),public.commercial_lead_notes_list(text,uuid),public.commercial_lead_delete(text,uuid) to authenticated;

create function public.commercial_lead_capture(p_division text,p_email text,p_tool text,p_bucket text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_hits int; v_slot timestamptz:=date_trunc('hour',now());
begin
 if p_division not in ('negocios','salud') or p_tool not in ('catalogo','rentabilidad','honorarios','cancelaciones','recordatorios','agenda','pagos','qr') or length(p_bucket)<>64 then raise exception 'Solicitud inválida'; end if;
 delete from public.commercial_lead_rate where slot<now()-interval '24 hours';
 insert into public.commercial_lead_rate(bucket,slot) values(p_bucket,v_slot)
 on conflict(bucket,slot) do update set hits=public.commercial_lead_rate.hits+1 returning hits into v_hits;
 if v_hits>10 then return false; end if;
 insert into public.commercial_leads(division,email,source,tool,contact_opt_in,consent_at,consent_version)
 values(p_division,lower(trim(p_email)),'herramientas',p_tool,true,now(),'herramientas-v1')
 on conflict(division,email) do update set last_seen_at=now(),updated_at=now(),contact_opt_in=true,consent_at=now(),consent_version='herramientas-v1';
 return true;
end $$;
revoke all on function public.commercial_lead_capture(text,text,text,text) from public,anon,authenticated;
grant execute on function public.commercial_lead_capture(text,text,text,text) to service_role;
