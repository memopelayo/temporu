-- Additive QA migration; no actual messages are sent by this SQL.
alter table public.commercial_leads add column confirmation_state text not null default 'none'
 check (confirmation_state in ('none','claimed','sent','failed','uncertain'));
alter table public.commercial_leads add column confirmation_claim uuid unique;
alter table public.commercial_leads add column confirmation_at timestamptz;

create function public.commercial_lead_capture_v2(p_division text,p_email text,p_tool text,p_bucket text,p_profession text,p_send_confirmation boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_claim uuid;
begin
 if p_profession is null or char_length(p_profession)>120 then raise exception 'Actividad no válida';end if;
 if not public.commercial_lead_capture(p_division,p_email,p_tool,p_bucket) then return jsonb_build_object('ok',false);end if;
 update public.commercial_leads set profession=case when profession='' then p_profession else profession end,
  consent_version='herramientas-v2'
 where division=p_division and email=lower(trim(p_email));
 -- Claim exactly once, including concurrent duplicate requests. Never automatically resend an uncertain delivery.
 if p_send_confirmation then
  update public.commercial_leads set confirmation_state='claimed',confirmation_claim=gen_random_uuid(),confirmation_at=now()
  where division=p_division and email=lower(trim(p_email)) and confirmation_state='none'
  returning confirmation_claim into v_claim;
 end if;
 return jsonb_build_object('ok',true,'claim',v_claim);
end $$;
create function public.commercial_lead_confirmation_result(p_claim uuid,p_state text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_state is null or p_state not in ('sent','failed','uncertain') then raise exception 'Estado inválido';end if;
 update public.commercial_leads set confirmation_state=p_state,confirmation_at=now()
 where confirmation_claim=p_claim and confirmation_state='claimed';
 return found;
end $$;
revoke all on function public.commercial_lead_capture_v2(text,text,text,text,text,boolean),public.commercial_lead_confirmation_result(uuid,text) from public,anon,authenticated;
grant execute on function public.commercial_lead_capture_v2(text,text,text,text,text,boolean),public.commercial_lead_confirmation_result(uuid,text) to service_role;
