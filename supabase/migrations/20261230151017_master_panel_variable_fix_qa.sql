create or replace function temporu_team_private.master_panel_action(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid[]; v_audience text; rid uuid; b public.businesses%rowtype; v_amount numeric; date_paid date; 
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Sin acceso' using errcode='42501'; end if;
 if p_action='send' then
  rid:=(p_payload->>'id')::uuid;
  v_audience:=p_payload->>'audience';
  if coalesce(char_length(btrim(p_payload->>'title')),0) not between 1 and 100 or coalesce(char_length(btrim(p_payload->>'body')),0) not between 1 and 1000 or coalesce(p_payload->>'priority','') not in ('normal','high') then raise exception 'Revisa el mensaje'; end if;
  if v_audience='all' then select array_agg(id) into target from public.businesses;
  elsif v_audience in ('solo','barberia','pro') then select array_agg(id) into target from public.businesses where plan=v_audience;
  elsif v_audience='business' then select array_agg(id) into target from public.businesses where id=(p_payload->>'business')::uuid;
  else raise exception 'Destinatarios no válidos'; end if;
  if coalesce(cardinality(target),0)=0 then raise exception 'No hay negocios destinatarios'; end if;
  insert into temporu_team_private.master_messages(id,actor,audience,recipients,title,body,priority)
  values(rid,auth.uid(),v_audience,target,btrim(p_payload->>'title'),btrim(p_payload->>'body'),p_payload->>'priority') on conflict(id) do nothing;
 elsif p_action='payment' then
  rid:=(p_payload->>'id')::uuid;
  select * into b from public.businesses where id=(p_payload->>'business')::uuid;
  if not found then raise exception 'Negocio no encontrado'; end if;
  v_amount:=(p_payload->>'amount')::numeric; date_paid:=(p_payload->>'date')::date;
  if v_amount is null or v_amount<=0 or v_amount>999999999.99 or date_paid is null or date_paid>(now() at time zone 'America/Mexico_City')::date or coalesce(char_length(p_payload->>'reference'),0)>150 then raise exception 'Revisa el importe, fecha y referencia'; end if;
  insert into temporu_team_private.master_manual_payments(id,actor,business_id,business_name,amount,paid_on,reference)
  values(rid,auth.uid(),b.id,b.name,v_amount,date_paid,coalesce(btrim(p_payload->>'reference'),'')) on conflict(id) do nothing;
 elsif p_action is distinct from 'list' then raise exception 'Acción inválida'; end if;
 return jsonb_build_object(
 'messages',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from (select id,title,body,priority,audience,cardinality(recipients) recipient_count,created_at from temporu_team_private.master_messages order by created_at desc limit 100)m),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from (select id,business_name,amount,paid_on,reference from temporu_team_private.master_manual_payments order by paid_on desc,created_at desc limit 100)p),
 'year_total',(select coalesce(sum(amount),0) from temporu_team_private.master_manual_payments where extract(year from paid_on)=extract(year from now() at time zone 'America/Mexico_City')));
end $$;
